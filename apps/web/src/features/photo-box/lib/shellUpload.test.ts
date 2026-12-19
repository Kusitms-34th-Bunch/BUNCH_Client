import type { PickedPhotoUpload } from '@app/bridge';
import { http } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ok as okEnvelope } from '@/mocks/lib/envelope';
import { server } from '@/mocks/server';
import {
  releaseShellPhotos,
  runShellUploadBatch,
  SHELL_IDLE_MS,
  uploadInShell,
} from './shellUpload';
import { uploadStatusStore } from './uploadStatus';

type Listener = (_event: PickedPhotoUpload) => void;
const shell = vi.hoisted(() => ({
  listeners: new Set<(_event: unknown) => void>(),
  uploadPickedPhotos: vi.fn(),
  releasePickedPhotos: vi.fn(() => Promise.resolve()),
}));
vi.mock('@/shared/bridge/client', () => ({
  appBridge: {
    addEventListener: (_name: string, listener: (_event: unknown) => void) => {
      shell.listeners.add(listener);
      return () => shell.listeners.delete(listener);
    },
  },
  photoUploadBridge: {
    isNativeMethodAvailable: () => true,
    uploadPickedPhotos: shell.uploadPickedPhotos,
    releasePickedPhotos: shell.releasePickedPhotos,
  },
}));

const emit: Listener = (event) => shell.listeners.forEach((listener) => listener(event));
const BATCH = '0f8fad5b-d9cb-469f-a165-70867728950e';
const ok = (photoId: number, result = 'STORED') =>
  JSON.stringify({ success: true, data: { photoId, result }, error: null });
const fail = (code: string) =>
  JSON.stringify({ success: false, data: null, error: { code, message: 'x' } });
const THUMB = `data:image/jpeg;base64,${btoa('\xff\xd8\xff\xe0thumb')}`;

// 쉘이 맡았다고 답한 뒤 이벤트를 차례로 보냄
const startWith = (events: PickedPhotoUpload[]) =>
  shell.uploadPickedPhotos.mockImplementation(() => {
    queueMicrotask(() => events.forEach(emit));
    return Promise.resolve({ status: 'started' });
  });

afterEach(() => {
  shell.listeners.clear();
  shell.uploadPickedPhotos.mockReset();
  shell.releasePickedPhotos.mockClear();
});

describe('uploadInShell', () => {
  it('쉘이 보낸 응답을 직접 올릴 때와 같은 규칙으로 결과로 바꾸고 고른 순서대로 돌려준다', async () => {
    startWith([
      { type: 'uploaded', uploadBatchId: BATCH, id: 'b', status: 400, body: fail('PHOTO_002') },
      { type: 'uploaded', uploadBatchId: BATCH, id: 'a', status: 201, body: ok(7) },
      {
        type: 'uploaded',
        uploadBatchId: BATCH,
        id: 'c',
        status: 200,
        body: ok(8, 'ALREADY_UPLOADED'),
      },
      { type: 'failed', uploadBatchId: BATCH, id: 'd', reason: 'network' },
      { type: 'uploaded', uploadBatchId: BATCH, id: 'e', status: 401, body: fail('AUTH_001') },
      { type: 'failed', uploadBatchId: BATCH, id: 'f', reason: 'unreadable' },
    ]);
    const photos = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({ id }));

    const results = await uploadInShell({ bunchId: '1', uploadBatchId: BATCH, photos });

    expect(results).toEqual([
      { outcome: 'added', photoId: '7' },
      { outcome: 'failed', limited: true, unknown: false },
      { outcome: 'skipped', photoId: '8' },
      { outcome: 'failed-retryable', retry: { kind: 'shell', photo: { id: 'd' } } },
      // 쉘은 토큰을 재발급하지 못해 만료는 다시 시도(웹이 세션을 확인한 뒤)
      { outcome: 'failed-retryable', retry: { kind: 'shell', photo: { id: 'e' } } },
      { outcome: 'failed' },
    ]);
  });

  it('성공(2xx)인데 응답 본문이 비면 실패가 아니라 id 모르는 추가로 센다(백그라운드 전송으로 끝난 사진)', async () => {
    startWith([
      { type: 'uploaded', uploadBatchId: BATCH, id: 'a', status: 201, body: '  ' },
      { type: 'uploaded', uploadBatchId: BATCH, id: 'b', status: 500, body: '' },
      { type: 'uploaded', uploadBatchId: BATCH, id: 'c', status: 201, body: '{}' },
      { type: 'uploaded', uploadBatchId: BATCH, id: 'd', status: 200, body: '<html>' },
    ]);

    const results = await uploadInShell({
      bunchId: '1',
      uploadBatchId: BATCH,
      photos: [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }],
    });

    expect(results?.[0]).toEqual({ outcome: 'added', photoId: undefined });
    // 서버 오류와, 본문이 있는데 형식이 틀린 2xx는 그대로 실패
    expect(results?.slice(1).map((result) => result.outcome)).not.toContain('added');
  });

  it('다른 묶음의 이벤트는 받지 않고, 쉘이 지원하지 않으면 null', async () => {
    startWith([
      {
        type: 'uploaded',
        uploadBatchId: '11111111-1111-4111-8111-111111111111',
        id: 'a',
        status: 201,
        body: ok(1),
      },
      { type: 'uploaded', uploadBatchId: BATCH, id: 'a', status: 201, body: ok(2) },
    ]);
    await expect(
      uploadInShell({ bunchId: '1', uploadBatchId: BATCH, photos: [{ id: 'a' }] }),
    ).resolves.toEqual([{ outcome: 'added', photoId: '2' }]);

    shell.uploadPickedPhotos.mockResolvedValue({ status: 'unsupported' });
    await expect(
      uploadInShell({ bunchId: '1', uploadBatchId: BATCH, photos: [{ id: 'a' }] }),
    ).resolves.toBeNull();
  });
});

describe('uploadInShell 묶음 presign 쉘(#798)', () => {
  const UPLOAD_A = '6f1c2b8e-1d2a-4c3b-9e4f-5a6b7c8d9e0f';

  it('저장소 전송을 마친 사진은 complete로 확정하고, presign 결과가 이미 끝난 사진은 요청 없이 결과로 바꾼다', async () => {
    const completed: string[][] = [];
    server.use(
      http.post('/api/bunches/:bunchId/photos/complete/batch', async ({ request }) => {
        const { uploadIds } = (await request.json()) as { uploadIds: string[] };
        completed.push(uploadIds);
        return okEnvelope({
          uploads: uploadIds.map((uploadId) => ({
            uploadId,
            status: 'READY',
            photoId: 31,
            result: 'STORED',
          })),
        });
      }),
    );
    startWith([
      {
        type: 'stored',
        uploadBatchId: BATCH,
        id: 'a',
        upload: { status: 'PRESIGNED', uploadId: UPLOAD_A },
      },
      {
        type: 'stored',
        uploadBatchId: BATCH,
        id: 'b',
        upload: { status: 'READY', photoId: 32, result: 'ALREADY_UPLOADED' },
      },
      {
        type: 'stored',
        uploadBatchId: BATCH,
        id: 'c',
        upload: { status: 'FAILED', errorCode: 'PHOTO_002' },
      },
      {
        type: 'stored',
        uploadBatchId: BATCH,
        id: 'd',
        upload: { status: 'FAILED', errorCode: 'PHOTO_007' },
      },
    ]);

    const results = await uploadInShell({
      bunchId: '1',
      uploadBatchId: BATCH,
      photos: [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }],
    });

    expect(completed).toEqual([[UPLOAD_A]]);
    expect(results).toEqual([
      { outcome: 'added', photoId: '31' },
      { outcome: 'skipped', photoId: '32' },
      { outcome: 'failed', limited: true, unknown: false },
      // 저장소 일시 장애는 다시 시도(쉘이 같은 가공 파일로 presign부터 다시)
      { outcome: 'failed-retryable', retry: { kind: 'shell', photo: { id: 'd' } } },
    ]);
  });
});

describe('uploadInShell 끊김', () => {
  it('쉘이 맡기 전에 거절하면 null(직접 올리는 경로로)', async () => {
    shell.uploadPickedPhotos.mockRejectedValue(new Error('invalid'));
    await expect(
      uploadInShell({ bunchId: '1', uploadBatchId: BATCH, photos: [{ id: 'a' }] }),
    ).resolves.toBeNull();
  });

  it('화면이 보이는 동안 이벤트가 끊기면 남은 사진을 다시 시도 대상으로 끝낸다', async () => {
    vi.useFakeTimers();
    try {
      startWith([{ type: 'uploaded', uploadBatchId: BATCH, id: 'a', status: 201, body: ok(1) }]);
      const pending = uploadInShell({
        bunchId: '1',
        uploadBatchId: BATCH,
        photos: [{ id: 'a' }, { id: 'b' }],
      });
      await vi.advanceTimersByTimeAsync(SHELL_IDLE_MS);
      await expect(pending).resolves.toEqual([
        { outcome: 'added', photoId: '1' },
        { outcome: 'failed-retryable', retry: { kind: 'shell', photo: { id: 'b' } } },
      ]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('맡았다는 응답이 오지 않아도 사진 결과가 다 정해지면 끝나고 구독을 정리한다', async () => {
    shell.uploadPickedPhotos.mockImplementation(() => {
      queueMicrotask(() =>
        emit({ type: 'uploaded', uploadBatchId: BATCH, id: 'a', status: 201, body: ok(1) }),
      );
      // bridge 시간 제한이 없어 응답이 끝내 오지 않는 경우
      return new Promise(() => {});
    });

    await expect(
      uploadInShell({ bunchId: '1', uploadBatchId: BATCH, photos: [{ id: 'a' }] }),
    ).resolves.toEqual([{ outcome: 'added', photoId: '1' }]);
    expect(shell.listeners.size).toBe(0);
  });

  it('결과 기록이 실패해도 업로드는 끝난다', async () => {
    startWith([{ type: 'uploaded', uploadBatchId: BATCH, id: 'a', status: 201, body: ok(1) }]);
    await expect(
      uploadInShell({
        bunchId: '1',
        uploadBatchId: BATCH,
        photos: [{ id: 'a' }],
        onResult: () => {
          throw new Error('render');
        },
      }),
    ).resolves.toEqual([{ outcome: 'added', photoId: '1' }]);
  });
});

describe('runShellUploadBatch', () => {
  it('상태 줄을 받음·결과로 두 칸씩 채우고, 다시 시도할 일이 없는 사진만 쉘이 놓아 주게 한다', async () => {
    const bunchId = 'shell-status';
    const progress: number[] = [];
    const unsubscribe = uploadStatusStore.subscribe(() => {
      const status = uploadStatusStore.getSnapshot()[bunchId];
      if (status?.phase === 'uploading') progress.push(status.progress);
    });
    startWith([
      { type: 'prepared', uploadBatchId: BATCH, id: 'a', thumbnail: THUMB },
      { type: 'uploaded', uploadBatchId: BATCH, id: 'a', status: 201, body: ok(1) },
      { type: 'prepared', uploadBatchId: BATCH, id: 'b' },
      { type: 'failed', uploadBatchId: BATCH, id: 'b', reason: 'network' },
    ]);
    const onAdded = vi.fn();

    const results = await runShellUploadBatch({
      targetBunchId: bunchId,
      uploadBatchId: BATCH,
      statusBunchId: bunchId,
      photos: [{ id: 'a' }, { id: 'b' }],
      retried: false,
      onAdded,
    });
    unsubscribe();

    expect(results?.map((result) => result.outcome)).toEqual(['added', 'failed-retryable']);
    expect(onAdded).toHaveBeenCalledTimes(1);
    // 2장 = 4칸: 받음(1/4) → 결과(2/4) → 썸네일 없는 사진은 결과 때 두 칸(4/4)
    expect(progress).toEqual(expect.arrayContaining([0, 0.25, 0.5, 1]));
    expect(shell.releasePickedPhotos).toHaveBeenCalledWith(['a']);
  });

  it('다시 시도에서 이미 있다고 나오면 방금 올라간 것으로 센다', async () => {
    startWith([
      {
        type: 'uploaded',
        uploadBatchId: BATCH,
        id: 'a',
        status: 200,
        body: ok(3, 'ALREADY_UPLOADED'),
      },
    ]);
    const results = await runShellUploadBatch({
      targetBunchId: 'retry',
      uploadBatchId: BATCH,
      statusBunchId: undefined,
      photos: [{ id: 'a' }],
      retried: true,
      onAdded: vi.fn(),
    });
    expect(results).toEqual([{ outcome: 'added', photoId: '3' }]);
  });
});

describe('releaseShellPhotos', () => {
  it('다시 시도 대상 중 쉘이 들고 있는 사진만 놓고, 없으면 부르지 않는다', () => {
    releaseShellPhotos([
      { kind: 'shell', photo: { id: 'a' } },
      { kind: 'item', item: { image: new Blob() } },
      { kind: 'shell', photo: { id: 'c' } },
    ]);
    expect(shell.releasePickedPhotos).toHaveBeenCalledWith(['a', 'c']);

    shell.releasePickedPhotos.mockClear();
    releaseShellPhotos([]);
    expect(shell.releasePickedPhotos).not.toHaveBeenCalled();
  });
});
