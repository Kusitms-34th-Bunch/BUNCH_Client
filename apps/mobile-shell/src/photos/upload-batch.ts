import type { PickedPhoto } from '@app/bridge';

/**
 * 사진 한 장 업로드의 multipart 필드(사진 파일 제외). 웹 `uploadPhoto`와 같은 규칙(#660)
 * 시각은 날짜가 있을 때만(서버 규칙), 없는 값은 필드를 빼고 보냄
 */
export const uploadFields = (
  photo: PickedPhoto,
  uploadBatchId: string,
  originalFileHash: string | undefined,
): Record<string, string> => ({
  uploadBatchId,
  ...(photo.capturedDate ? { capturedDate: photo.capturedDate } : {}),
  ...(photo.capturedDate && photo.capturedTime ? { capturedTime: photo.capturedTime } : {}),
  ...(photo.capturedUtcOffset ? { capturedUtcOffset: photo.capturedUtcOffset } : {}),
  ...(photo.sourceType ? { sourceType: photo.sourceType } : {}),
  ...(originalFileHash ? { originalFileHash } : {}),
});

/** 사진함 업로드 BFF 경로(웹 주소 기준) */
export const uploadPath = (bunchId: string) => `/api/bunches/${encodeURIComponent(bunchId)}/photos`;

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
