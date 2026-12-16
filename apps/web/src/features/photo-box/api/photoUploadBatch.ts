import type { components } from '@app/api-core/generated';
import { ApiError, INVALID_RESPONSE_CODE, type ApiContract } from '@app/api-core';
import { z } from 'zod';
import { bffApi, requestData } from '@/shared/api/client/bffApi';
import { isSourceType, isUtcOffset, type UploadPhotoInput } from './photoUpload';

/** 묶음 presign·complete·상태 조회 한 번에 담을 수 있는 수(서버 1~50) */
export const MAX_UPLOAD_BATCH = 50;

/** 저장소 PUT 1번의 제한 시간. 모바일 네트워크에서 수 MB를 보내므로 BFF 요청보다 길게 둠 */
const STORAGE_PUT_TIMEOUT_MS = 60_000;

const statusSchema = z.enum(['PRESIGNED', 'PROCESSING', 'READY', 'FAILED']);
const resultSchema = z.enum(['STORED', 'MERGED', 'ALREADY_UPLOADED']);

const presignResultSchema = z.object({
  clientKey: z.string(),
  status: statusSchema,
  uploadId: z.uuid().nullish(),
  presignedUrl: z.string().nullish(),
  headers: z.record(z.string(), z.string()).nullish(),
  photoId: z.number().int().positive().nullish(),
  result: resultSchema.nullish(),
  errorCode: z.string().nullish(),
}) satisfies z.ZodType<ApiContract<components['schemas']['PhotoPresignBatchItemResponse']>>;

const presignBatchResponseSchema = z.object({
  results: z.array(presignResultSchema),
}) satisfies z.ZodType<ApiContract<components['schemas']['PhotoPresignBatchResponse']>>;

const uploadStatusSchema = z.object({
  uploadId: z.uuid(),
  status: statusSchema,
  photoId: z.number().int().positive().nullish(),
  result: resultSchema.nullish(),
  errorCode: z.string().nullish(),
}) satisfies z.ZodType<ApiContract<components['schemas']['PhotoUploadStatusResponse']>>;

const uploadStatusListSchema = z.object({
  uploads: z.array(uploadStatusSchema),
}) satisfies z.ZodType<ApiContract<components['schemas']['PhotoUploadStatusListResponse']>>;

export type PresignResult = z.infer<typeof presignResultSchema>;
export type UploadStatus = z.infer<typeof uploadStatusSchema>;

export type PresignPhotoInput = Pick<
  UploadPhotoInput,
  'capturedDate' | 'capturedTime' | 'capturedUtcOffset' | 'sourceType' | 'originalFileHash'
> & {
  /** 응답의 사진별 결과를 요청 항목과 맞추는 키(같은 요청 안에서 유일) */
  clientKey: string;
  contentLength: number;
  /** 올릴 바이트의 SHA-256(소문자 hex). 같은 사진이면 서버가 PUT 없이 READY, 저장소는 무결성 검사 */
  fileHash?: string | undefined;
};

const SHA256_HEX = /^[0-9a-f]{64}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}:\d{2}$/;

// 서버 확인 전: 시각은 multipart처럼 'HH:mm:ss' 문자열로 보냄(Swagger는 LocalTime 객체)
type PresignItemRequest = Omit<
  components['schemas']['PhotoPresignBatchItemRequest'],
  'capturedTime'
> & { capturedTime?: string };

// 서버가 거절할 형식은 필드를 빼고 보냄. 묶음은 한 항목의 형식 오류로 요청 전체가 거절되므로 multipart보다 넓게 거름
const toPresignItem = ({
  clientKey,
  contentLength,
  fileHash,
  originalFileHash,
  capturedDate,
  capturedTime,
  capturedUtcOffset,
  sourceType,
}: PresignPhotoInput) =>
  ({
    clientKey,
    contentType: 'image/jpeg',
    contentLength,
    ...(fileHash && SHA256_HEX.test(fileHash) ? { fileHash } : {}),
    ...(originalFileHash && SHA256_HEX.test(originalFileHash) ? { originalFileHash } : {}),
    ...(capturedDate && DATE.test(capturedDate) ? { capturedDate } : {}),
    // 날짜 없이 시각만 보내면 서버가 거절하므로 날짜가 있을 때만
    ...(capturedDate && DATE.test(capturedDate) && capturedTime && TIME.test(capturedTime)
      ? { capturedTime }
      : {}),
    ...(capturedUtcOffset && isUtcOffset(capturedUtcOffset) ? { capturedUtcOffset } : {}),
    ...(sourceType && isSourceType(sourceType) ? { sourceType } : {}),
  }) satisfies PresignItemRequest;

const photosPath = (bunchId: string) => `bunches/${encodeURIComponent(bunchId)}/photos`;

/**
 * 사진 여러 장의 저장소 업로드 주소를 한 번에 받음(최대 `MAX_UPLOAD_BATCH`장)
 * 사진별 `status`: PRESIGNED면 주소로 PUT, READY면 이미 있는 사진, FAILED면 `errorCode`(한도 `PHOTO_001`~`003` 등), PROCESSING이면 같은 사진을 처리 중
 */
export const presignPhotoUploads = (
  bunchId: string,
  uploadBatchId: string,
  photos: readonly PresignPhotoInput[],
) =>
  requestData(
    bffApi.post(`${photosPath(bunchId)}/presign/batch`, {
      json: { uploadBatchId, photos: photos.map(toPresignItem) },
    }),
    presignBatchResponseSchema,
    'photo presign batch',
  );

/** 저장소에 올린 사진들의 확정을 요청. 이미 확정된 것도 멱등으로 현재 상태를 돌려줌 */
export const completePhotoUploads = (bunchId: string, uploadIds: readonly string[]) =>
  requestData(
    bffApi.post(`${photosPath(bunchId)}/complete/batch`, {
      json: {
        uploadIds: [...uploadIds],
      } satisfies components['schemas']['PhotoCompleteBatchRequest'],
    }),
    uploadStatusListSchema,
    'photo complete batch',
  );

/** 업로드 여러 건의 처리 상태 */
export const getPhotoUploadStatuses = (bunchId: string, uploadIds: readonly string[]) =>
  requestData(
    bffApi.get(`${photosPath(bunchId)}/uploads`, {
      searchParams: new URLSearchParams(uploadIds.map((id) => ['ids', id])),
    }),
    uploadStatusListSchema,
    'photo upload status',
  );

export const invalidUploadResponse = (context: string) =>
  new ApiError({
    message: '응답 형식이 올바르지 않습니다.',
    category: 'validation',
    code: INVALID_RESPONSE_CODE,
    data: { context },
  });

/** 저장소에 닿지 못함(거절·주소 만료·연결 실패·시간 초과). 새 주소로 다시 보내면 될 수 있어 「다시 시도」 대상 */
export const STORAGE_UNAVAILABLE_CODE = 'UPLOAD_STORAGE_UNAVAILABLE';
/** 저장소에 올린 뒤 처리가 제한 시간 안에 끝나지 않음. 저장 여부를 몰라 「다시 시도」 대상 */
export const UPLOAD_PROCESSING_CODE = 'UPLOAD_PROCESSING';

const storageUnavailable = (cause?: unknown) =>
  new ApiError({
    message: '사진을 올리지 못했습니다.',
    category: 'server',
    status: 502,
    code: STORAGE_UNAVAILABLE_CODE,
    cause,
  });

/**
 * presign 주소로 저장소에 직접 PUT. 사용자 토큰·쿠키는 보내지 않고 서버가 서명한 헤더만 그대로 씀
 * https 주소만 받고 리다이렉트는 따르지 않음
 */
export const putPhotoToStorage = async (
  presignedUrl: string | null | undefined,
  headers: Record<string, string> | null | undefined,
  image: Blob,
) => {
  // URL.parse는 Safari 18 이상이라 iOS 17 WebView에서도 도는 new URL로
  let url: URL | undefined;
  try {
    url = new URL(presignedUrl ?? '');
  } catch {
    url = undefined;
  }
  if (url?.protocol !== 'https:' || url.username || url.password) {
    throw invalidUploadResponse('photo presign batch');
  }
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'PUT',
      headers: headers ?? {},
      body: image,
      credentials: 'omit',
      redirect: 'error',
      signal: AbortSignal.timeout(STORAGE_PUT_TIMEOUT_MS),
    });
  } catch (error) {
    throw storageUnavailable(error);
  }
  if (!response.ok) throw storageUnavailable();
};
