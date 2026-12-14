// @vitest-environment node

import { ApiError, normalizeError } from '@app/api-core';
import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { uploadPhotoThroughPresign } from './photoUpload';

type Call = {
  method: string;
  url: string;
  headers: Headers;
  body: Uint8Array | undefined;
  signal: AbortSignal;
};
type Reply = (call: Call) => Response | undefined;

const BASE = 'https://backend.example.com/api/v1/bunches/7/photos/';
const STORAGE = 'https://storage.example.com/bucket/key?X-Amz-Signature=abc';
const UPLOAD_ID = '6f1c2a5e-9d1b-4c3e-8a7f-1b2c3d4e5f60';
const PHOTO = new Uint8Array([1, 2, 3, 4, 5]);

let calls: Call[] = [];

const envelope = (data: unknown, status = 200) =>
  new Response(JSON.stringify(status < 300 ? { success: true, data, error: null } : data), {
    status,
    headers: { 'content-type': 'application/json' },
  });

/** 받은 순서대로 응답을 고름(맞는 응답이 없으면 테스트 실패) */
const stubFetch = (...replies: Reply[]) => {
  calls = [];
  const queue = [...replies];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request | URL | string, init?: RequestInit) => {
      const request = input instanceof Request ? input : new Request(input, init);
      const body = request.body ? new Uint8Array(await request.arrayBuffer()) : undefined;
      const call = {
        method: request.method,
        url: request.url,
        headers: request.headers,
        body,
        signal: request.signal,
      };
      calls.push(call);
      const response = queue.shift()?.(call);
      if (!response) throw new Error(`예상하지 않은 요청: ${call.method} ${call.url}`);
      return response;
    }),
  );
};

const at =
  (method: string, url: string, response: () => Response): Reply =>
  (call) =>
    call.method === method && call.url === url ? response() : undefined;

const presigned = () =>
  envelope({
    status: 'PRESIGNED',
    uploadId: UPLOAD_ID,
    presignedUrl: STORAGE,
    headers: { 'Content-Type': 'image/jpeg', 'Content-Length': String(PHOTO.byteLength) },
    expiresAt: '2026-12-13T12:10:00Z',
  });
const status = (data: Record<string, unknown>) => () => envelope({ uploadId: UPLOAD_ID, ...data });
const ready = status({ status: 'READY', photoId: 42, result: 'STORED' });

const form = (fields: Record<string, string> = {}, type = 'image/jpeg') => {
  const data = new FormData();
  data.append('photo', new File([PHOTO], 'photo.jpg', { type }));
  data.append('uploadBatchId', 'batch-1');
  for (const [name, value] of Object.entries(fields)) data.append(name, value);
  return data;
};

const upload = (data = form()) =>
  uploadPhotoThroughPresign({ bunchId: '7', form: data, accessToken: 'token-a' });

const json = (call: Call | undefined) =>
  JSON.parse(new TextDecoder().decode(call?.body)) as Record<string, unknown>;

beforeEach(() => {
  vi.stubEnv('API_BASE_URL', 'https://backend.example.com/');
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('uploadPhotoThroughPresign', () => {
  it('presign → 저장소 PUT → complete → 상태 확인 순서로 처리하고 기존 응답 모양으로 돌려준다', async () => {
    stubFetch(
      at('POST', `${BASE}presign`, presigned),
      at('PUT', STORAGE, () => new Response(null, { status: 200 })),
      at('POST', `${BASE}complete`, status({ status: 'PROCESSING' })),
      at('GET', `${BASE}uploads/${UPLOAD_ID}`, ready),
    );

    // 파트의 Content-Type은 보내는 쪽이 정하는 값이라 저장 형식으로 쓰지 않음
    const data = form({ capturedDate: '2026-12-13', unknown: 'x' }, 'text/html');
    await expect(upload(data)).resolves.toEqual({
      photoId: 42,
      result: 'STORED',
    });

    const [presign, put, complete, poll] = calls;
    expect(presign?.headers.get('authorization')).toBe('Bearer token-a');
    expect(json(presign)).toEqual({
      uploadBatchId: 'batch-1',
      capturedDate: '2026-12-13',
      contentType: 'image/jpeg',
      contentLength: PHOTO.byteLength,
      fileHash: createHash('sha256').update(PHOTO).digest('hex'),
    });
    // 저장소에는 사용자 토큰 없이 서버가 서명한 헤더와 사진 바이트만
    expect(put?.headers.get('authorization')).toBeNull();
    expect(put?.headers.get('content-type')).toBe('image/jpeg');
    expect(put?.headers.get('content-length')).toBe(String(PHOTO.byteLength));
    expect(put?.body).toEqual(PHOTO);
    expect(json(complete)).toEqual({ uploadId: UPLOAD_ID });
    expect(poll?.headers.get('authorization')).toBe('Bearer token-a');
  });

  it('presign에서 이미 READY(같은 사진)면 저장소에 보내지 않는다', async () => {
    stubFetch(
      at('POST', `${BASE}presign`, () =>
        envelope({ status: 'READY', photoId: 9, result: 'ALREADY_UPLOADED' }),
      ),
    );

    await expect(upload()).resolves.toEqual({ photoId: 9, result: 'ALREADY_UPLOADED' });
    expect(calls).toHaveLength(1);
  });

  it('저장소 PUT이 실패하면 새 주소를 받아 한 번만 다시 보낸다', async () => {
    stubFetch(
      at('POST', `${BASE}presign`, presigned),
      at('PUT', STORAGE, () => new Response(null, { status: 403 })),
      at('POST', `${BASE}presign`, presigned),
      at('PUT', STORAGE, () => new Response(null, { status: 200 })),
      at('POST', `${BASE}complete`, ready),
    );

    await expect(upload()).resolves.toEqual({ photoId: 42, result: 'STORED' });
  });

  it('다시 보낸 PUT도 실패하면(연결 실패 포함) 다시 시도 대상(502)으로 알린다', async () => {
    stubFetch(
      at('POST', `${BASE}presign`, presigned),
      at('PUT', STORAGE, () => new Response(null, { status: 500 })),
      at('POST', `${BASE}presign`, presigned),
      at('PUT', STORAGE, () => {
        throw new TypeError('fetch failed');
      }),
    );

    await expect(upload()).rejects.toMatchObject({
      status: 502,
      code: 'BFF_UPSTREAM_UNAVAILABLE',
    });
  });

  it.each(['http://169.254.169.254/x', 'https://user:pass@storage.example.com/x'])(
    'https가 아니거나 계정 정보가 든 저장소 주소(%s)는 보내지 않고 계약 위반으로 끝낸다',
    async (presignedUrl) => {
      stubFetch(
        at('POST', `${BASE}presign`, () =>
          envelope({ status: 'PRESIGNED', uploadId: UPLOAD_ID, presignedUrl }),
        ),
      );

      await expect(upload()).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
      expect(calls).toHaveLength(1);
    },
  );

  it('presign이 처리 중(PROCESSING)이면 저장소에 보내지 않고 상태를 확인한다', async () => {
    stubFetch(
      at('POST', `${BASE}presign`, () => envelope({ status: 'PROCESSING', uploadId: UPLOAD_ID })),
      at('GET', `${BASE}uploads/${UPLOAD_ID}`, ready),
    );

    await expect(upload()).resolves.toEqual({ photoId: 42, result: 'STORED' });
  });

  it('상태 확인 1번의 일시 오류로 끝내지 않고 다음 확인을 한다', async () => {
    stubFetch(
      at('POST', `${BASE}presign`, presigned),
      at('PUT', STORAGE, () => new Response(null, { status: 200 })),
      at('POST', `${BASE}complete`, status({ status: 'PROCESSING' })),
      at('GET', `${BASE}uploads/${UPLOAD_ID}`, () => envelope({ error: { code: 'X' } }, 503)),
      at('GET', `${BASE}uploads/${UPLOAD_ID}`, ready),
    );

    await expect(upload()).resolves.toEqual({ photoId: 42, result: 'STORED' });
  });

  it('READY인데 사진 id가 없으면 계약 위반으로 끝낸다', async () => {
    stubFetch(
      at('POST', `${BASE}presign`, presigned),
      at('PUT', STORAGE, () => new Response(null, { status: 200 })),
      at('POST', `${BASE}complete`, status({ status: 'READY' })),
    );

    await expect(upload()).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
  });

  it('complete가 일시 오류면 사진을 다시 보내지 않고 complete만 다시 부른다', async () => {
    stubFetch(
      at('POST', `${BASE}presign`, presigned),
      at('PUT', STORAGE, () => new Response(null, { status: 200 })),
      at('POST', `${BASE}complete`, () => envelope({ error: { code: 'X' } }, 503)),
      at('POST', `${BASE}complete`, ready),
    );

    await expect(upload()).resolves.toEqual({ photoId: 42, result: 'STORED' });
  });

  it('complete가 헤더만 보내고 본문을 멈추면 10초에 끊고 complete만 다시 부른다', async () => {
    vi.useFakeTimers();
    // 실제 fetch처럼 요청 취소 신호가 오면 본문 읽기가 실패하는 응답
    const stalled: Reply = (call) =>
      call.method === 'POST' && call.url === `${BASE}complete`
        ? new Response(
            new ReadableStream({
              start(controller) {
                call.signal.addEventListener('abort', () => controller.error(call.signal.reason));
              },
            }),
            { status: 200, headers: { 'content-type': 'application/json' } },
          )
        : undefined;
    stubFetch(
      at('POST', `${BASE}presign`, presigned),
      at('PUT', STORAGE, () => new Response(null, { status: 200 })),
      stalled,
      at('POST', `${BASE}complete`, ready),
    );

    const result = upload();
    await vi.advanceTimersByTimeAsync(10_000);

    await expect(result).resolves.toEqual({ photoId: 42, result: 'STORED' });
  });

  it('presign이 FAILED면 상태 조회로 서버 오류 코드를 받아 전한다', async () => {
    stubFetch(
      at('POST', `${BASE}presign`, status({ status: 'FAILED' })),
      at(
        'GET',
        `${BASE}uploads/${UPLOAD_ID}`,
        status({ status: 'FAILED', errorCode: 'PHOTO_007' }),
      ),
    );

    await expect(upload()).rejects.toMatchObject({ status: 422, code: 'PHOTO_007' });
  });

  it('presign이 FAILED인데 FAILED가 아닌 조회 결과면 공통 실패 코드(422)로 끝낸다', async () => {
    stubFetch(
      at('POST', `${BASE}presign`, status({ status: 'FAILED' })),
      at('GET', `${BASE}uploads/${UPLOAD_ID}`, status({ status: 'PROCESSING' })),
    );

    await expect(upload()).rejects.toMatchObject({ status: 422, code: 'PHOTO_UPLOAD_FAILED' });
  });

  it('presign이 FAILED인데 상태 조회가 일시 오류면 사진 실패로 바꾸지 않고 그 오류를 전한다', async () => {
    stubFetch(
      at('POST', `${BASE}presign`, status({ status: 'FAILED' })),
      at('GET', `${BASE}uploads/${UPLOAD_ID}`, () => envelope({ error: { code: 'X' } }, 503)),
    );

    const error = await upload().catch((caught: unknown) => normalizeError(caught));
    expect(error).toMatchObject({ status: 503 });
  });

  it('처리가 FAILED면 서버 오류 코드로 다시 시도하지 않을 실패(422)를 알린다', async () => {
    stubFetch(
      at('POST', `${BASE}presign`, presigned),
      at('PUT', STORAGE, () => new Response(null, { status: 200 })),
      at('POST', `${BASE}complete`, status({ status: 'FAILED', errorCode: 'PHOTO_005' })),
    );

    await expect(upload()).rejects.toMatchObject({ status: 422, code: 'PHOTO_005' });
  });

  it('한도 같은 presign 거절은 서버의 상태·코드를 그대로 전한다', async () => {
    stubFetch(
      at('POST', `${BASE}presign`, () =>
        envelope({ success: false, error: { code: 'PHOTO_002', message: '오늘 한도' } }, 400),
      ),
    );

    // route의 오류 응답 변환(`toErrorResponse`)과 같은 정규화
    const error = await upload().catch((caught: unknown) => normalizeError(caught));
    expect(error).toMatchObject({ status: 400, code: 'PHOTO_002' });
  });

  it('제한 시간 안에 READY가 되지 않으면 저장 여부를 모르는 실패(504)로 끝낸다', async () => {
    vi.useFakeTimers();
    stubFetch(
      at('POST', `${BASE}presign`, presigned),
      at('PUT', STORAGE, () => new Response(null, { status: 200 })),
      at('POST', `${BASE}complete`, status({ status: 'PROCESSING' })),
      ...Array.from({ length: 300 }, () =>
        at('GET', `${BASE}uploads/${UPLOAD_ID}`, status({ status: 'PROCESSING' })),
      ),
    );

    const result = upload().catch((error: unknown) => error);
    await vi.advanceTimersByTimeAsync(45_000);

    expect(await result).toMatchObject({ status: 504, code: 'BFF_UPLOAD_PROCESSING' });
  });

  it('사진 파일이 없으면 백엔드를 부르지 않고 400', async () => {
    stubFetch();
    const data = new FormData();
    data.append('uploadBatchId', 'batch-1');

    const error = await upload(data).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 400, code: 'BFF_INVALID_REQUEST' });
    expect(calls).toHaveLength(0);
  });
});
