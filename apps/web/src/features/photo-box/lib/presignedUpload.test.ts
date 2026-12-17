import { ApiError } from '@app/api-core';
import { HttpResponse, http } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mockDb } from '@/mocks/db';
import { MOCK_BUNCH_ID } from '@/mocks/db/seed';
import { MOCK_STORAGE_ORIGIN } from '@/mocks/handlers/photos';
import { fail, ok } from '@/mocks/lib/envelope';
import { server } from '@/mocks/server';
import {
  completePhotoUploads,
  presignPhotoUploads,
  putPhotoToStorage,
} from '../api/photoUploadBatch';
import { isRetryableUploadError, isUploadLimitError } from './photoUpload';
import { createPresignedUploader } from './presignedUpload';

const bunchId = String(MOCK_BUNCH_ID);
const jpeg = (seed: string) => new Blob([`jpeg-bytes-${seed}`], { type: 'image/jpeg' });
const findPhoto = (photoId: number) =>
  mockDb.get().photos.find((photo) => photo.photoId === photoId);

// 보낸 요청의 method와 경로(저장소는 출처 포함)
let requests: string[] = [];
const record = ({ request }: { request: Request }) => {
  const url = new URL(request.url);
  requests.push(
    `${request.method} ${url.origin === MOCK_STORAGE_ORIGIN ? url.origin : ''}${url.pathname}`,
  );
};
server.events.on('request:start', record);
afterEach(() => {
  requests = [];
  vi.useRealTimers();
});

const count = (pattern: string) => requests.filter((line) => line.includes(pattern)).length;

/**
 * 해시 계산을 붙잡았다가 `release`에서 한꺼번에 끝냄. 사진들이 같은 틱에 presign 대기열에 들어가 묶음 조건이 고정됨
 * (실제 해시는 계산하고 결과만 붙잡음)
 */
const holdHashes = () => {
  const held: (() => void)[] = [];
  const digest = crypto.subtle.digest.bind(crypto.subtle);
  const spy = vi
    .spyOn(crypto.subtle, 'digest')
    .mockImplementation((algorithm, data) =>
      digest(algorithm, data).then(
        (hash) => new Promise<ArrayBuffer>((resolve) => held.push(() => resolve(hash))),
      ),
    );
  return async (expected: number) => {
    await vi.waitFor(() => expect(held).toHaveLength(expected));
    spy.mockRestore();
    held.splice(0).forEach((release) => release());
  };
};

// complete 요청마다 담긴 uploadId 수(가짜 서버 응답은 그대로)
const recordCompleteSizes = () => {
  const sizes: number[] = [];
  server.use(
    http.post('/api/bunches/:bunchId/photos/complete/batch', async ({ request }) => {
      sizes.push(((await request.clone().json()) as { uploadIds: string[] }).uploadIds.length);
      return undefined;
    }),
  );
  return sizes;
};

const rejection = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error('업로드가 실패해야 해요.');
};

describe('createPresignedUploader', () => {
  it('같은 순간 올린 사진은 presign·complete를 한 번씩 묶어 보내고 저장소에는 사진마다 PUT한다', async () => {
    const release = holdHashes();
    const completeSizes = recordCompleteSizes();
    const upload = createPresignedUploader(bunchId, crypto.randomUUID());

    const uploading = Promise.all([
      upload({ image: jpeg('a'), capturedDate: '2026-05-01', capturedTime: '10:00:00' }),
      upload({ image: jpeg('b') }),
      upload({ image: jpeg('c') }),
    ]);
    await release(3);
    const results = await uploading;

    expect(results.map((result) => result.result)).toEqual(['STORED', 'STORED', 'STORED']);
    expect(count('/photos/presign/batch')).toBe(1);
    expect(count(`PUT ${MOCK_STORAGE_ORIGIN}`)).toBe(3);
    // PUT이 끝나는 시점은 사진마다 달라 complete 묶음 수는 고정하지 않고 담긴 수만 확인
    expect(completeSizes.reduce((sum, size) => sum + size, 0)).toBe(3);
    expect(findPhoto(results[0].photoId)).toMatchObject({
      capturedDate: '2026-05-01',
      capturedTime: '10:00:00',
    });
  });

  it('내가 이미 올린 사진은 presign이 바로 ALREADY_UPLOADED를 줘 저장소에 보내지 않는다', async () => {
    const image = jpeg('dup');
    const first = await createPresignedUploader(bunchId, crypto.randomUUID())({ image });
    requests = [];

    const again = await createPresignedUploader(bunchId, crypto.randomUUID())({ image });

    expect(again).toEqual({ photoId: first.photoId, result: 'ALREADY_UPLOADED' });
    expect(count(`PUT ${MOCK_STORAGE_ORIGIN}`)).toBe(0);
    expect(count('/photos/complete/batch')).toBe(0);
  });

  it('한 묶음이 50장을 넘으면 넘친 사진은 한도 오류(PHOTO_003)로 끝난다', async () => {
    const release = holdHashes();
    const upload = createPresignedUploader(bunchId, crypto.randomUUID());

    const uploading = Promise.allSettled(
      Array.from({ length: 51 }, (_, index) => upload({ image: jpeg(`limit-${index}`) })),
    );
    await release(51);
    const settled = await uploading;

    const rejected = settled.filter((result) => result.status === 'rejected');
    expect(rejected).toHaveLength(1);
    expect(isUploadLimitError((rejected[0] as PromiseRejectedResult).reason)).toBe(true);
    // 묶음 API는 최대 50장씩이라 presign은 두 번
    expect(count('/photos/presign/batch')).toBe(2);
  });

  it('저장소 PUT이 실패하면 새 주소를 받아 한 번 더 보낸다', async () => {
    let failed = false;
    server.use(
      http.put(`${MOCK_STORAGE_ORIGIN}/uploads/:uploadId`, () => {
        if (failed) return undefined;
        failed = true;
        return new HttpResponse(null, { status: 403 });
      }),
    );

    const result = await createPresignedUploader(
      bunchId,
      crypto.randomUUID(),
    )({
      image: jpeg('put-retry'),
    });

    expect(result.result).toBe('STORED');
    expect(count('/photos/presign/batch')).toBe(2);
  });

  it('두 번 모두 저장소에 닿지 못하면 「다시 시도」 대상 오류로 끝난다', async () => {
    server.use(http.put(`${MOCK_STORAGE_ORIGIN}/uploads/:uploadId`, () => HttpResponse.error()));

    const error = await rejection(
      createPresignedUploader(bunchId, crypto.randomUUID())({ image: jpeg('put-fail') }),
    );

    expect(isRetryableUploadError(error)).toBe(true);
  });

  it('complete 뒤 처리 중이면 상태를 다시 확인해 READY 결과를 돌려준다', async () => {
    server.use(
      http.post('/api/bunches/:bunchId/photos/complete/batch', async ({ request }) => {
        const { uploadIds } = (await request.json()) as { uploadIds: string[] };
        return ok({
          uploads: uploadIds.map((uploadId) => ({ uploadId, status: 'PROCESSING' })),
        });
      }),
      http.get('/api/bunches/:bunchId/photos/uploads', ({ request }) => {
        const ids = new URL(request.url).searchParams.getAll('ids');
        return ok({
          uploads: ids.map((uploadId) => ({
            uploadId,
            status: 'READY',
            photoId: 9_001,
            result: 'STORED',
          })),
        });
      }),
    );

    const result = await createPresignedUploader(
      bunchId,
      crypto.randomUUID(),
    )({
      image: jpeg('processing'),
    });

    expect(result).toEqual({ photoId: 9_001, result: 'STORED' });
    expect(count('/photos/uploads')).toBe(1);
  });

  it('처리가 FAILED로 끝나면 서버 오류 코드를 그대로 담아 던진다', async () => {
    server.use(
      http.post('/api/bunches/:bunchId/photos/complete/batch', async ({ request }) => {
        const { uploadIds } = (await request.json()) as { uploadIds: string[] };
        return ok({
          uploads: uploadIds.map((uploadId) => ({
            uploadId,
            status: 'FAILED',
            errorCode: 'PHOTO_007',
          })),
        });
      }),
    );

    const error = await rejection(
      createPresignedUploader(bunchId, crypto.randomUUID())({ image: jpeg('failed') }),
    );

    expect(error).toMatchObject({ code: 'PHOTO_007', status: 422 });
    expect(isRetryableUploadError(error)).toBe(true);
  });

  it('presign이 https가 아닌 주소를 주면 보내지 않고 응답 형식 오류로 끝난다', async () => {
    server.use(
      http.post('/api/bunches/:bunchId/photos/presign/batch', async ({ request }) => {
        const { photos } = (await request.json()) as { photos: { clientKey: string }[] };
        return ok({
          results: photos.map(({ clientKey }) => ({
            clientKey,
            status: 'PRESIGNED',
            uploadId: crypto.randomUUID(),
            presignedUrl: 'http://storage.example/upload',
          })),
        });
      }),
    );

    const error = await rejection(
      createPresignedUploader(bunchId, crypto.randomUUID())({ image: jpeg('http') }),
    );

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ code: 'INVALID_RESPONSE' });
    expect(count(`PUT `)).toBe(0);
  });
  it('묶음 presign이 400으로 거절되면 사진마다 다시 보내 거절된 사진만 실패한다', async () => {
    const bad = new Blob(['bad-size-photo-bytes'], { type: 'image/jpeg' });
    server.use(
      http.post('/api/bunches/:bunchId/photos/presign/batch', async ({ request }) => {
        const { photos } = (await request.clone().json()) as {
          photos: { contentLength: number }[];
        };
        const rejected =
          photos.length > 1 || photos.some((photo) => photo.contentLength === bad.size);
        return rejected ? fail(400, 'COMMON_001') : undefined;
      }),
    );
    const release = holdHashes();
    const upload = createPresignedUploader(bunchId, crypto.randomUUID());

    const uploading = Promise.allSettled([
      upload({ image: jpeg('isolate') }),
      upload({ image: bad }),
    ]);
    await release(2);
    const [good, failed] = await uploading;

    expect(good).toMatchObject({ status: 'fulfilled', value: { result: 'STORED' } });
    expect(failed).toMatchObject({ status: 'rejected', reason: { code: 'COMMON_001' } });
    expect(count('/photos/presign/batch')).toBe(3);
  });

  it('complete가 일시 오류면 사진을 다시 보내지 않고 complete만 한 번 더 부른다', async () => {
    let failedOnce = false;
    server.use(
      http.post('/api/bunches/:bunchId/photos/complete/batch', () => {
        if (failedOnce) return undefined;
        failedOnce = true;
        return fail(503, 'COMMON_500');
      }),
    );

    const result = await createPresignedUploader(
      bunchId,
      crypto.randomUUID(),
    )({
      image: jpeg('complete-retry'),
    });

    expect(result.result).toBe('STORED');
    expect(count('/photos/complete/batch')).toBe(2);
    expect(count(`PUT ${MOCK_STORAGE_ORIGIN}`)).toBe(1);
  });

  it('처리가 45초 안에 끝나지 않으면 저장 여부를 모르는 「다시 시도」 대상 오류로 끝난다', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const processing = (uploadIds: string[]) =>
      ok({ uploads: uploadIds.map((uploadId) => ({ uploadId, status: 'PROCESSING' })) });
    server.use(
      http.post('/api/bunches/:bunchId/photos/complete/batch', async ({ request }) =>
        processing(((await request.json()) as { uploadIds: string[] }).uploadIds),
      ),
      http.get('/api/bunches/:bunchId/photos/uploads', ({ request }) => {
        // 확인 한 번에 시계를 30초씩 넘겨 두 번째 확인 뒤 마감
        vi.setSystemTime(Date.now() + 30_000);
        return processing(new URL(request.url).searchParams.getAll('ids'));
      }),
    );

    const error = await rejection(
      createPresignedUploader(bunchId, crypto.randomUUID())({ image: jpeg('timeout') }),
    );

    expect(error).toMatchObject({ code: 'UPLOAD_PROCESSING', status: 504 });
    expect(isRetryableUploadError(error)).toBe(true);
    expect(count('/photos/uploads')).toBe(2);
  });
  it('묶음의 50번째 사진도 저장소 실패 뒤 새 주소를 받아 올라간다(같은 사진은 장수에 다시 세지 않음)', async () => {
    let failed = false;
    server.use(
      http.put(`${MOCK_STORAGE_ORIGIN}/uploads/:uploadId`, () => {
        if (failed) return undefined;
        failed = true;
        return new HttpResponse(null, { status: 403 });
      }),
    );
    const release = holdHashes();
    const upload = createPresignedUploader(bunchId, crypto.randomUUID());

    const uploading = Promise.all(
      Array.from({ length: 50 }, (_, index) => upload({ image: jpeg(`full-${index}`) })),
    );
    await release(50);
    const results = await uploading;

    expect(results.every((result) => result.result === 'STORED')).toBe(true);
    expect(count('/photos/presign/batch')).toBe(2);
  });

  it('마감 뒤에 도착한 상태 확인 응답은 쓰지 않고 「다시 시도」 대상 오류로 끝난다', async () => {
    // 시계는 멈춰 두고 확인 때만 넘김. 타이머는 실제 시간
    vi.useFakeTimers({ toFake: ['Date'] });
    let polls = 0;
    server.use(
      http.post('/api/bunches/:bunchId/photos/complete/batch', async ({ request }) => {
        const { uploadIds } = (await request.json()) as { uploadIds: string[] };
        return ok({ uploads: uploadIds.map((uploadId) => ({ uploadId, status: 'PROCESSING' })) });
      }),
      http.get('/api/bunches/:bunchId/photos/uploads', async ({ request }) => {
        const ids = new URL(request.url).searchParams.getAll('ids');
        polls += 1;
        if (polls === 1) {
          // 마감까지 0.7초만 남김
          vi.setSystemTime(Date.now() + 44_300);
          return ok({ uploads: ids.map((uploadId) => ({ uploadId, status: 'PROCESSING' })) });
        }
        // 두 번째 확인은 남은 시간보다 늦게 READY
        await new Promise((resolve) => setTimeout(resolve, 1_500));
        return ok({
          uploads: ids.map((uploadId) => ({
            uploadId,
            status: 'READY',
            photoId: 9_002,
            result: 'STORED',
          })),
        });
      }),
    );

    const error = await rejection(
      createPresignedUploader(bunchId, crypto.randomUUID())({ image: jpeg('late-status') }),
    );

    expect(error).toMatchObject({ code: 'UPLOAD_PROCESSING', status: 504 });
    expect(polls).toBe(2);
  });
  it('사진함이 가득 차도 해시 없이 보낸 같은 사진은 PUT 바이트로 확정할 때 합쳐진다', async () => {
    const image = jpeg('full-box-hashless');
    const first = await createPresignedUploader(bunchId, crypto.randomUUID())({ image });
    // 사진함을 1,000장으로 채움
    mockDb.update((current) => {
      const sample = current.photos.find((photo) => photo.bunchId === MOCK_BUNCH_ID)!;
      const filled = current.photos.filter((photo) => photo.bunchId === MOCK_BUNCH_ID).length;
      return {
        ...current,
        photos: [
          ...current.photos,
          ...Array.from({ length: 1000 - filled }, (_, index) => ({
            ...sample,
            photoId: 500_000 + index,
            contentHash: `filled-${index}`,
          })),
        ],
      };
    });

    const { results } = await presignPhotoUploads(bunchId, crypto.randomUUID(), [
      { clientKey: '1', contentLength: image.size },
    ]);
    const target = results[0];
    expect(target).toMatchObject({ status: 'PRESIGNED' });
    await putPhotoToStorage(target?.presignedUrl, target?.headers, image);
    const { uploads } = await completePhotoUploads(bunchId, [target?.uploadId ?? '']);

    expect(uploads[0]).toMatchObject({
      status: 'READY',
      photoId: first.photoId,
      result: 'ALREADY_UPLOADED',
    });
  });
});
