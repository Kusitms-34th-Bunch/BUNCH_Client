import type { PickedPhoto, PickedPhotoUpload } from '@app/bridge';
import { z } from 'zod';
import type { PreparedPhoto } from './picked-photos';

/** 묶음 presign 한 번에 담는 사진 수. 가공을 다 기다리지 않고 이만큼 모이면 주소를 받아 전송을 시작함(#798) */
export const PRESIGN_CHUNK = 10;

/** 묶음 presign BFF 경로(웹 주소 기준) */
export const presignPath = (bunchId: string) =>
  `/api/bunches/${encodeURIComponent(bunchId)}/photos/presign/batch`;

/**
 * 묶음 presign 요청 본문. 사진 정보는 bridge 계약에서 이미 검사한 값이고, 시각은 날짜가 있을 때만(서버 규칙)
 * 가공 파일의 크기·해시는 서버가 저장소 서명에 묶어 다른 파일을 올리지 못하게 함
 */
export const presignBody = (
  uploadBatchId: string,
  items: readonly { clientKey: string; photo: PickedPhoto; prepared: PreparedPhoto }[],
) =>
  JSON.stringify({
    uploadBatchId,
    photos: items.map(({ clientKey, photo, prepared }) => ({
      clientKey,
      contentType: 'image/jpeg',
      contentLength: prepared.size,
      ...(prepared.fileHash ? { fileHash: prepared.fileHash } : {}),
      ...(prepared.originalFileHash ? { originalFileHash: prepared.originalFileHash } : {}),
      ...(photo.capturedDate ? { capturedDate: photo.capturedDate } : {}),
      ...(photo.capturedDate && photo.capturedTime ? { capturedTime: photo.capturedTime } : {}),
      ...(photo.capturedUtcOffset ? { capturedUtcOffset: photo.capturedUtcOffset } : {}),
      ...(photo.sourceType ? { sourceType: photo.sourceType } : {}),
    })),
  });

const presignResultSchema = z.object({
  clientKey: z.string(),
  status: z.enum(['PRESIGNED', 'PROCESSING', 'READY', 'FAILED']),
  uploadId: z.uuid().nullish(),
  presignedUrl: z.string().nullish(),
  headers: z.record(z.string(), z.string()).nullish(),
  photoId: z.number().int().positive().nullish(),
  result: z.enum(['STORED', 'MERGED', 'ALREADY_UPLOADED']).nullish(),
  errorCode: z.string().nullish(),
});
export type PresignResult = z.infer<typeof presignResultSchema>;

const presignEnvelopeSchema = z.object({
  success: z.literal(true),
  data: z.object({ results: z.array(z.unknown()) }),
});

/** 2xx 응답 본문에서 사진별 presign 결과. 형식이 틀린 항목은 빼고(그 사진만 실패), 본문이 틀리면 없음 */
export const parsePresignResults = (body: string): PresignResult[] | undefined => {
  try {
    const parsed = presignEnvelopeSchema.safeParse(JSON.parse(body));
    if (!parsed.success) return undefined;
    return parsed.data.data.results.flatMap((item) => {
      const result = presignResultSchema.safeParse(item);
      return result.success ? [result.data] : [];
    });
  } catch {
    return undefined;
  }
};

/**
 * 저장소 PUT 주소: 백엔드가 고정한 R2 호스트(운영·개발 같은 계정, 2026-12-19 확인)의 https만
 * 서버가 준 값이어도 쉘이 파일을 보낼 곳이라 다시 확인. RN의 URL은 표준 파서가 아니라(백슬래시 등) 문자열 전체를 정규식으로 판정
 */
const STORAGE_URL =
  /^https:\/\/67e6dbcbc1d362cf8d959c8b3131593f\.r2\.cloudflarestorage\.com\/[^@\\\s#]*$/;

export const isStorageUrl = (value: string | null | undefined): value is string =>
  typeof value === 'string' && STORAGE_URL.test(value);

type StoredUpload = Extract<PickedPhotoUpload, { type: 'stored' }>['upload'];

/** 웹에 넘길 사진 상태(주소·서명 헤더는 빼고, 없는 값은 필드를 뺌) */
export const storedUpload = (result: PresignResult): StoredUpload => ({
  status: result.status,
  ...(result.uploadId ? { uploadId: result.uploadId } : {}),
  ...(result.photoId ? { photoId: result.photoId } : {}),
  ...(result.result ? { result: result.result } : {}),
  ...(result.errorCode ? { errorCode: result.errorCode.slice(0, 64) } : {}),
});

/** 응답 본문을 계약 상한(`MAX_UPLOAD_RESPONSE_BODY`) 안으로. 서버 envelope은 작아 보통 그대로, 넘치면 웹이 형식 오류로 봄 */
export const clampBody = (body: string, max: number) =>
  body.length <= max ? body : body.slice(0, max);

/** Live Activity에 보일 진행(여러 묶음을 한 줄로 합침) */
export type UploadProgress = {
  total: number;
  /** 응답을 받은 사진(성공·실패 모두) */
  settled: number;
  failed: number;
};

export const EMPTY_PROGRESS: UploadProgress = { total: 0, settled: 0, failed: 0 };

export const addPhotos = (progress: UploadProgress, count: number): UploadProgress => ({
  ...progress,
  total: progress.total + count,
});

export const settlePhoto = (progress: UploadProgress, ok: boolean): UploadProgress => ({
  ...progress,
  settled: Math.min(progress.total, progress.settled + 1),
  failed: ok ? progress.failed : progress.failed + 1,
});

export const isFinished = (progress: UploadProgress) =>
  progress.total > 0 && progress.settled >= progress.total;

/** 2xx 응답만 성공으로 셈(본문 해석은 웹이 함, 여기는 아일랜드 숫자용) */
export const isOkStatus = (status: number) => status >= 200 && status < 300;
