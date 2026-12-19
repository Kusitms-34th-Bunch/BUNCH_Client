import { ApiError, normalizeError } from '@app/api-core';
import type { UploadItem } from './uploadItem';
import {
  MAX_UPLOAD_BATCH,
  STORAGE_UNAVAILABLE_CODE,
  UPLOAD_PROCESSING_CODE,
  completePhotoUploads,
  getPhotoUploadStatuses,
  invalidUploadResponse,
  presignPhotoUploads,
  putPhotoToStorage,
  type PresignPhotoInput,
  type PresignResult,
  type UploadStatus,
} from '../api/photoUploadBatch';

/**
 * 처리 상태 확인 간격. 확인 1번이 BFF 프록시 요청 1건이라 서버 간 확인(200ms)보다 길게 둠
 * 시계 기준 같은 순간에 확인해, 기다리는 사진들이 한 요청으로 묶임
 */
const POLL_INTERVAL_MS = 500;
/** 저장소에 올린 뒤 READY를 기다리는 상한. 넘으면 저장 여부를 모르는 실패(504)로 「다시 시도」 대상 */
const PROCESSING_TIMEOUT_MS = 45_000;

type Pending<Key, Value> = {
  key: Key;
  resolve: (value: Value) => void;
  reject: (error: unknown) => void;
};

/**
 * 같은 틱에 들어온 요청을 모아 최대 `MAX_UPLOAD_BATCH`개씩 한 번에 보냄
 * `run`은 키와 같은 순서로 결과를 돌려주고, 한 키만 실패하면 그 자리에 `ApiError`를 둠
 */
const createBatcher = <Key, Value>(run: (keys: Key[]) => Promise<(Value | ApiError)[]>) => {
  let queue: Pending<Key, Value>[] = [];
  const flush = () => {
    const batch = queue;
    queue = [];
    for (let start = 0; start < batch.length; start += MAX_UPLOAD_BATCH) {
      const chunk = batch.slice(start, start + MAX_UPLOAD_BATCH);
      run(chunk.map((entry) => entry.key)).then(
        (values) =>
          chunk.forEach((entry, index) => {
            const value = values[index] as Value | ApiError;
            if (value instanceof ApiError) entry.reject(value);
            else entry.resolve(value);
          }),
        (error: unknown) => chunk.forEach((entry) => entry.reject(error)),
      );
    }
  };
  return (key: Key) =>
    new Promise<Value>((resolve, reject) => {
      if (queue.length === 0) setTimeout(flush, 0);
      queue.push({ key, resolve, reject });
    });
};

const byUploadId = (ids: readonly string[], uploads: readonly UploadStatus[]) =>
  ids.map((id) => uploads.find((upload) => upload.uploadId === id));

// 보안 컨텍스트(https·localhost)가 아니면 계산하지 않고 해시 없이 보냄(서버는 선택 값)
const sha256Hex = async (image: Blob) => {
  if (!globalThis.crypto?.subtle) return undefined;
  const digest = await crypto.subtle.digest('SHA-256', await image.arrayBuffer());
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
};

const isTransient = (error: unknown) => {
  const normalized = normalizeError(error);
  return normalized.category === 'network' || (normalized.status ?? 0) >= 500;
};

const isStorageFailure = (error: unknown) =>
  error instanceof ApiError && error.code === STORAGE_UNAVAILABLE_CODE;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const TIMED_OUT = Symbol('timed out');

/** `ms` 안에 끝나지 않으면 `TIMED_OUT`. 요청 자체는 끊지 않음 */
const within = async <Value>(promise: Promise<Value>, ms: number) => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<typeof TIMED_OUT>((resolve) => {
    timer = setTimeout(() => resolve(TIMED_OUT), Math.max(0, ms));
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
};

// 서버는 계속 처리할 수 있어 저장 여부를 모르는 실패. 다시 보내면 같은 해시라 서버가 중복으로 판별
const processingTimeout = () =>
  new ApiError({
    message: '사진 처리가 늦어지고 있습니다.',
    category: 'server',
    status: 504,
    code: UPLOAD_PROCESSING_CODE,
  });

type UploadState = Pick<UploadStatus, 'status' | 'photoId' | 'result' | 'errorCode'>;

/** READY면 결과, FAILED면 오류, 아직 처리 중이면 undefined */
const settled = (state: UploadState, context: string) => {
  if (state.status === 'FAILED') {
    // 결과는 errorCode로 나눔(일시 장애 PHOTO_007은 다시 시도, 한도 PHOTO_001~003은 실패 확정, 2026-12-19 서버 확인)
    throw new ApiError({
      message: '사진을 처리하지 못했습니다.',
      category: 'validation',
      status: 422,
      code: state.errorCode ?? 'UPLOAD_FAILED',
    });
  }
  if (state.status !== 'READY') return undefined;
  if (!state.photoId || !state.result) throw invalidUploadResponse(context);
  return { photoId: state.photoId, result: state.result };
};

/**
 * 저장소 전송 뒤의 마무리: complete → READY 확인(#798). 같은 순간의 complete·상태 확인은 묶음 API 한 번으로 합침
 * presign 결과(전송을 마친 `PRESIGNED`, 이미 있는 `READY`, 처리 중 `PROCESSING`, `FAILED`)를 받아 `uploadPhoto`와 같은 모양의 결과·오류로
 * 쉘이 저장소 전송까지 맡은 사진(`stored` 이벤트)도 이것으로 마무리함
 */
export const createUploadFinisher = (bunchId: string) => {
  const complete = createBatcher(async (ids: string[]) =>
    byUploadId(ids, (await completePhotoUploads(bunchId, ids)).uploads),
  );
  const readStatus = createBatcher(async (ids: string[]) =>
    byUploadId(ids, (await getPhotoUploadStatuses(bunchId, ids)).uploads),
  );

  const completeOne = async (uploadId: string) => {
    const state = await complete(uploadId);
    if (!state) throw invalidUploadResponse('photo complete batch');
    return state;
  };

  return async (target: UploadState & { uploadId?: string | null | undefined }) => {
    const done = settled(target, 'photo presign batch');
    if (done) return done;
    const uploadId = target.uploadId;
    if (!uploadId) throw invalidUploadResponse('photo presign batch');

    // 저장소에는 올라갔으니 complete 일시 오류는 complete만 한 번 더(사진을 다시 보내지 않음)
    let state: UploadState =
      target.status === 'PRESIGNED'
        ? await completeOne(uploadId).catch((error: unknown) => {
            if (isTransient(error)) return completeOne(uploadId);
            throw error;
          })
        : target;

    const deadline = Date.now() + PROCESSING_TIMEOUT_MS;
    for (;;) {
      const result = settled(state, 'photo upload status');
      if (result) return result;
      if (Date.now() + POLL_INTERVAL_MS > deadline) throw processingTimeout();
      await wait(POLL_INTERVAL_MS - (Date.now() % POLL_INTERVAL_MS));
      let found: Awaited<ReturnType<typeof readStatus>> | typeof TIMED_OUT;
      try {
        // 진행 중인 확인도 남은 시간까지만 기다림(마감 뒤 응답은 쓰지 않음)
        found = await within(readStatus(uploadId), deadline - Date.now());
      } catch (error) {
        // 확인 1번의 일시 오류로 끝내지 않음(사진은 이미 저장소에 있음). 다음 확인으로
        if (!isTransient(error)) throw error;
        continue;
      }
      if (found === TIMED_OUT) throw processingTimeout();
      state = found ?? state;
    }
  };
};

/**
 * 한 묶음(같은 `uploadBatchId`)의 사진을 presign → 저장소 PUT → complete → READY 확인으로 올리는 함수(#798)
 * 같은 순간의 presign·complete·상태 확인은 묶음 API 한 번으로 합침. 결과·오류는 `uploadPhoto`와 같은 모양
 */
export const createPresignedUploader = (bunchId: string, uploadBatchId: string) => {
  const finish = createUploadFinisher(bunchId);
  let nextKey = 0;
  const requestPresign = async (photos: PresignPhotoInput[]) => {
    const { results } = await presignPhotoUploads(bunchId, uploadBatchId, photos);
    return photos.map((photo) => results.find((result) => result.clientKey === photo.clientKey));
  };
  const presign = createBatcher(async (photos: PresignPhotoInput[]) => {
    try {
      return await requestPresign(photos);
    } catch (error) {
      // 한 항목의 형식 오류로 요청 전체가 거절되면(400) 사진마다 다시 보내 그 사진만 실패
      if (photos.length === 1 || normalizeError(error).status !== 400) throw error;
      return Promise.all(
        photos.map((photo) =>
          requestPresign([photo]).then(
            ([result]) => result,
            (single: unknown) => normalizeError(single),
          ),
        ),
      );
    }
  });

  const presignOne = async (input: Omit<PresignPhotoInput, 'clientKey'>) => {
    nextKey += 1;
    const target = await presign({ ...input, clientKey: String(nextKey) });
    if (!target) throw invalidUploadResponse('photo presign batch');
    return target;
  };

  return async ({ image, ...info }: UploadItem) => {
    const input = { ...info, contentLength: image.size, fileHash: await sha256Hex(image) };
    let target: PresignResult = await presignOne(input);
    if (target.status === 'PRESIGNED') {
      try {
        await putPhotoToStorage(target.presignedUrl, target.headers, image);
      } catch (error) {
        // 저장소 실패(주소 만료·일시 오류)만 새 주소로 한 번 다시
        if (!isStorageFailure(error)) throw error;
        target = await presignOne(input);
        if (target.status === 'PRESIGNED') {
          await putPhotoToStorage(target.presignedUrl, target.headers, image);
        }
      }
    }
    return finish(target);
  };
};
