import 'server-only';
import type { components } from '@app/api-core/generated';
import {
  ApiError,
  INVALID_RESPONSE_CODE,
  normalizeError,
  parseOrThrow,
  unwrapEnvelope,
  type ApiContract,
} from '@app/api-core';
import { isHTTPError, type ResponsePromise } from 'ky';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { createServerApi } from './serverClient';

// 백엔드와 정한 상태 확인 간격(150~200ms)
const POLL_INTERVAL_MS = 200;
// 함수 실행 상한(route `maxDuration` 60초) 안에 응답하도록. 이 시각 전에 시작한 마지막 백엔드 요청(최대 10초)까지 고려
const DEADLINE_MS = 45_000;
// 백엔드 요청 1건의 제한 시간(`createServerApi` 기본값). 남은 시간이 이보다 적으면 새 요청을 시작하지 않음
const REQUEST_TIMEOUT_MS = 10_000;
// 저장소 PUT 1번의 상한. 첫 PUT이 남은 시간을 다 써서 다시 보낼 시간이 없어지지 않게
const STORAGE_PUT_TIMEOUT_MS = 15_000;
// 앱이 multipart로 보내는 사진 정보 필드. presign 요청에 그대로 옮김(그 밖의 필드는 버림)
const FORWARDED_FIELDS = [
  'uploadBatchId',
  'capturedDate',
  // 서버 확인 전: multipart처럼 'HH:mm:ss' 문자열로 보냄(Swagger는 LocalTime 객체)
  'capturedTime',
  'capturedUtcOffset',
  'sourceType',
  'originalFileHash',
] as const satisfies readonly (keyof components['schemas']['PhotoPresignRequest'])[];

const statusSchema = z.enum(['PRESIGNED', 'PROCESSING', 'READY', 'FAILED']);
const resultSchema = z.enum(['STORED', 'MERGED', 'ALREADY_UPLOADED']);

const presignResponseSchema = z.object({
  status: statusSchema,
  uploadId: z.uuid().nullish(),
  presignedUrl: z.string().nullish(),
  headers: z.record(z.string(), z.string()).nullish(),
  photoId: z.number().int().positive().nullish(),
  result: resultSchema.nullish(),
}) satisfies z.ZodType<ApiContract<components['schemas']['PhotoPresignResponse']>>;

const uploadStatusResponseSchema = z.object({
  uploadId: z.uuid(),
  status: statusSchema,
  photoId: z.number().int().positive().nullish(),
  result: resultSchema.nullish(),
  errorCode: z.string().nullish(),
}) satisfies z.ZodType<ApiContract<components['schemas']['PhotoUploadStatusResponse']>>;

type UploadState = z.infer<typeof uploadStatusResponseSchema>;

export type PhotoUploadResult = { photoId: number; result: z.infer<typeof resultSchema> };

const invalidResponse = (context: string) =>
  new ApiError({
    message: '응답 형식이 올바르지 않습니다.',
    category: 'validation',
    code: INVALID_RESPONSE_CODE,
    data: { context },
  });

// 저장소에 닿지 못함(거절·연결 실패·시간 초과): 다시 보내면 될 수 있는 실패
const storageUnavailable = (cause?: unknown) =>
  new ApiError({
    message: '사진을 올리지 못했습니다.',
    category: 'server',
    status: 502,
    code: 'BFF_UPSTREAM_UNAVAILABLE',
    cause,
  });

/** READY면 결과, FAILED면 오류, 아직 처리 중이면 undefined */
const settled = (state: UploadState): PhotoUploadResult | undefined => {
  if (state.status === 'FAILED') {
    // ponytail: errorCode 목록이 정해지지 않아 FAILED는 모두 다시 보내도 같은 실패(4xx)로 봄. 일시 실패 코드가 정해지면 그 코드만 재시도로
    throw new ApiError({
      message: '사진을 처리하지 못했습니다.',
      category: 'validation',
      status: 422,
      code: state.errorCode ?? 'PHOTO_UPLOAD_FAILED',
    });
  }
  if (state.status !== 'READY') return undefined;
  if (!state.photoId || !state.result) throw invalidResponse('photo upload status');
  return { photoId: state.photoId, result: state.result };
};

/** presign 주소로 저장소에 직접 PUT. 사용자 토큰은 보내지 않고 서버가 서명한 헤더만 그대로 씀 */
const putToStorage = async (
  presignedUrl: string | null | undefined,
  headers: Record<string, string> | null | undefined,
  bytes: Uint8Array<ArrayBuffer>,
  timeoutMs: number,
) => {
  const url = URL.parse(presignedUrl ?? '');
  // https 주소만, 주소에 계정 정보가 든 것은 거절(서명 주소에는 없음)
  if (url?.protocol !== 'https:' || url.username || url.password) {
    throw invalidResponse('photo presign');
  }
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'PUT',
      headers: headers ?? {},
      body: bytes,
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    throw storageUnavailable(error);
  }
  // 본문을 읽지 않으므로 연결 반환을 위해 닫음
  await response.body?.cancel();
  if (!response.ok) throw storageUnavailable();
};

const isTransient = (error: unknown) => {
  const normalized = normalizeError(error);
  return normalized.category === 'network' || (normalized.status ?? 0) >= 500;
};

/**
 * 사진 1장 업로드를 presign → 저장소 PUT → complete → READY 확인으로 대신 처리(#778)
 * 앱·웹은 기존처럼 multipart 1건만 보내고 같은 `{ photoId, result }`를 받음(쉘 백그라운드 전송·Live Activity 유지)
 */
export const uploadPhotoThroughPresign = async ({
  bunchId,
  form,
  accessToken,
}: {
  bunchId: string;
  form: FormData;
  accessToken: string;
}): Promise<PhotoUploadResult> => {
  const deadline = Date.now() + DEADLINE_MS;
  const remaining = () => deadline - Date.now();
  const photo = form.get('photo');
  if (!(photo instanceof File) || photo.size === 0) {
    throw new ApiError({
      message: '사진 파일이 없습니다.',
      category: 'validation',
      status: 400,
      code: 'BFF_INVALID_REQUEST',
    });
  }
  const bytes = new Uint8Array(await photo.arrayBuffer());
  const fields = Object.fromEntries(
    FORWARDED_FIELDS.flatMap((name) => {
      const value = form.get(name);
      return typeof value === 'string' && value !== '' ? [[name, value]] : [];
    }),
  );

  const api = await createServerApi({ accessToken, timeoutMs: REQUEST_TIMEOUT_MS });
  const base = `api/v1/bunches/${bunchId}/photos/`;
  // ky timeout은 응답 헤더까지라 본문 읽기까지 같은 시간으로 끊음. 끊기면 연결 실패(일시 오류)로 처리
  const readJson = async (request: (signal: AbortSignal) => ResponsePromise) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      return await request(controller.signal).json();
    } catch (error) {
      // 끊는 순간 도착한 HTTP 오류는 상태 코드 유지
      if (!controller.signal.aborted || isHTTPError(error)) throw error;
      throw new ApiError({
        message: '백엔드 응답이 늦어지고 있습니다.',
        category: 'network',
        cause: error,
      });
    } finally {
      clearTimeout(timer);
    }
  };
  const presign = async () =>
    parseOrThrow(
      presignResponseSchema,
      unwrapEnvelope(
        await readJson((signal) =>
          api.post(`${base}presign`, {
            signal,
            json: {
              ...fields,
              // 웹·쉘은 JPEG만 보냄. 파트의 Content-Type(보내는 쪽이 정함)을 저장 형식으로 쓰지 않음
              contentType: 'image/jpeg',
              contentLength: bytes.byteLength,
              // 업로드할 바이트의 해시: 같은 사진이면 서버가 PUT 없이 바로 READY, 저장소는 무결성 검사
              fileHash: createHash('sha256').update(bytes).digest('hex'),
            },
          }),
        ),
      ),
      'photo presign',
    );
  const readStatus = async (request: Promise<unknown>, context: string) =>
    parseOrThrow(uploadStatusResponseSchema, unwrapEnvelope(await request), context);
  const complete = (uploadId: string) =>
    readStatus(
      readJson((signal) => api.post(`${base}complete`, { json: { uploadId }, signal })),
      'photo complete',
    );
  const status = (uploadId: string) =>
    readStatus(
      readJson((signal) =>
        api.get(`${base}uploads/${encodeURIComponent(uploadId)}`, { retry: 0, signal }),
      ),
      'photo upload status',
    );
  const put = (target: z.infer<typeof presignResponseSchema>) =>
    putToStorage(
      target.presignedUrl,
      target.headers,
      bytes,
      Math.max(1, Math.min(STORAGE_PUT_TIMEOUT_MS, remaining())),
    );

  let upload = await presign();
  if (upload.status === 'PRESIGNED') {
    try {
      await put(upload);
    } catch (error) {
      // 저장소 실패(주소 만료 403·일시 오류)만 새 주소로 한 번 다시. 응답 형식 오류나 시간이 없으면 그대로 실패
      const canRetry =
        error instanceof ApiError &&
        error.code === 'BFF_UPSTREAM_UNAVAILABLE' &&
        remaining() > REQUEST_TIMEOUT_MS;
      if (!canRetry) throw error;
      upload = await presign();
      if (upload.status === 'PRESIGNED') await put(upload);
    }
  }
  if (upload.status === 'READY' && upload.photoId && upload.result) {
    return { photoId: upload.photoId, result: upload.result };
  }
  const uploadId = upload.uploadId;
  if (!uploadId) throw invalidResponse('photo presign');

  let state: UploadState;
  if (upload.status === 'PRESIGNED') {
    // 저장소에는 올라갔으니 complete만 한 번 더(사진을 다시 보내지 않음)
    state = await complete(uploadId).catch((error: unknown) => {
      if (isTransient(error) && remaining() > REQUEST_TIMEOUT_MS) return complete(uploadId);
      throw error;
    });
  } else if (upload.status === 'FAILED') {
    // presign 응답에는 errorCode가 없어 상태 조회로 받음(재시도 가능 코드 전달). 조회 실패면 공통 실패 코드
    const fallback = { uploadId, status: 'FAILED' as const };
    state = await status(uploadId).then(
      (found) => (found.status === 'FAILED' ? found : fallback),
      () => fallback,
    );
  } else {
    state = { uploadId, status: upload.status };
  }

  for (;;) {
    const result = settled(state);
    if (result) return result;
    if (remaining() <= POLL_INTERVAL_MS) {
      // 서버는 계속 처리할 수 있어 저장 여부를 모르는 실패(5xx). 다시 보내면 같은 해시라 서버가 중복으로 판별
      throw new ApiError({
        message: '사진 처리가 늦어지고 있습니다.',
        category: 'server',
        status: 504,
        code: 'BFF_UPLOAD_PROCESSING',
      });
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    try {
      state = await status(uploadId);
    } catch (error) {
      // 조회 1번의 일시 오류로 끝내지 않음(사진은 이미 저장소에 있음). 다음 확인으로
      if (!isTransient(error)) throw error;
    }
  }
};
