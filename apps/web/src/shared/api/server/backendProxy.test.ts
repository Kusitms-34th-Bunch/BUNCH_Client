// @vitest-environment node

import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { proxyToBackend, toBackendPath } from './backendProxy';

type Captured = { url: string; method: string; headers: Headers; body: string | undefined };

let captured: Captured[] = [];

const stubBackend = (response: Response | Error) => {
  captured = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((input: URL, init: RequestInit) => {
      captured.push({
        url: input.toString(),
        method: init.method ?? 'GET',
        headers: new Headers(init.headers),
        body: init.body ? new TextDecoder().decode(init.body as ArrayBuffer) : undefined,
      });
      return response instanceof Error ? Promise.reject(response) : Promise.resolve(response);
    }),
  );
};

const request = (
  path: string,
  init: {
    method?: string;
    cookie?: string;
    body?: string;
    contentType?: string;
    idempotencyKey?: string;
    requestId?: string;
  } = {},
) =>
  new NextRequest(`https://app.example.com/api/${path}`, {
    method: init.method ?? 'GET',
    headers: {
      ...(init.cookie ? { cookie: init.cookie } : {}),
      ...(init.contentType ? { 'content-type': init.contentType } : {}),
      ...(init.idempotencyKey ? { 'idempotency-key': init.idempotencyKey } : {}),
      ...(init.requestId ? { 'x-request-id': init.requestId } : {}),
      accept: 'application/json',
    },
    ...(init.body === undefined ? {} : { body: init.body }),
  });

beforeEach(() => {
  vi.stubEnv('API_BASE_URL', 'https://backend.example.com/');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('toBackendPath', () => {
  it('토큰·쿠키를 다루지 않는 약관 API만 auth 아래에서 허용한다', () => {
    expect(toBackendPath(['auth', 'terms'])).toBe('api/v1/auth/terms');
    expect(toBackendPath(['auth', 'terms', 'agreements'])).toBe('api/v1/auth/terms/agreements');
    // 정확히 일치하는 경로만 허용(하위·상위·우회 조각은 거부)
    expect(toBackendPath(['auth', 'terms', 'agreements', 'x'])).toBeUndefined();
    expect(toBackendPath(['auth', 'terms', '..', 'reissue'])).toBeUndefined();
    expect(toBackendPath(['auth', 'termsx'])).toBeUndefined();
    expect(toBackendPath(['auth'])).toBeUndefined();
    // 대소문자만 바꾼 우회
    expect(toBackendPath(['Auth', 'login'])).toBeUndefined();
    expect(toBackendPath(['AUTH', 'reissue'])).toBeUndefined();
    expect(toBackendPath(['Auth', 'terms'])).toBeUndefined();
  });

  it('BFF 경로 조각을 백엔드 /api/v1 경로로 바꾸고 조각은 인코딩한다', () => {
    expect(toBackendPath(['members', 'nickname-availability'])).toBe(
      'api/v1/members/nickname-availability',
    );
    expect(toBackendPath(['invitations', '번치 초대'])).toBe(
      'api/v1/invitations/%EB%B2%88%EC%B9%98%20%EC%B4%88%EB%8C%80',
    );
  });

  it('인증 경로·빈 경로·경로 조작 조각은 거부한다', () => {
    expect(toBackendPath([])).toBeUndefined();
    expect(toBackendPath(['auth', 'reissue'])).toBeUndefined();
    expect(toBackendPath(['auth', 'login'])).toBeUndefined();
    expect(toBackendPath(['auth', 'logout'])).toBeUndefined();
    expect(toBackendPath(['members', '..', 'admin'])).toBeUndefined();
    expect(toBackendPath(['members', '.'])).toBeUndefined();
    expect(toBackendPath(['members', 'a/b'])).toBeUndefined();
    expect(toBackendPath(['members', 'a\\b'])).toBeUndefined();
    expect(toBackendPath(['members', 'a\nb'])).toBeUndefined();
  });
});

describe('proxyToBackend', () => {
  it('access 쿠키를 Bearer로 붙이고 브라우저 쿠키는 넘기지 않으며 쿼리스트링을 유지한다', async () => {
    stubBackend(
      new Response('{"success":true}', {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );

    const response = await proxyToBackend(
      request('members/nickname-availability?nickname=%EB%B2%88%EC%B9%98', {
        cookie: 'accessToken=a-1; other=x',
      }),
      ['members', 'nickname-availability'],
    );

    expect(response.status).toBe(200);
    expect(captured[0]?.url).toBe(
      'https://backend.example.com/api/v1/members/nickname-availability?nickname=%EB%B2%88%EC%B9%98',
    );
    expect(captured[0]?.headers.get('authorization')).toBe('Bearer a-1');
    expect(captured[0]?.headers.get('cookie')).toBeNull();
    expect(captured[0]?.headers.get('accept')).toBe('application/json');
  });

  it('쿠키가 없으면 인증 헤더 없이 전달한다(공개 API)', async () => {
    stubBackend(new Response(null, { status: 200 }));

    await proxyToBackend(request('invitations/token-1'), ['invitations', 'token-1']);

    expect(captured[0]?.headers.get('authorization')).toBeNull();
  });

  it('본문과 content-type(multipart boundary 포함)을 그대로 전달한다', async () => {
    stubBackend(new Response(null, { status: 204 }));
    const contentType = 'multipart/form-data; boundary=abc';
    const body = '--abc\r\nContent-Disposition: form-data; name="photo"\r\n\r\nx\r\n--abc--';

    const response = await proxyToBackend(
      request('bunches/1/profile-image', {
        method: 'PUT',
        body,
        contentType,
        cookie: 'accessToken=a-1',
      }),
      ['bunches', '1', 'profile-image'],
    );

    expect(response.status).toBe(204);
    expect(captured[0]).toMatchObject({ method: 'PUT', body });
    expect(captured[0]?.headers.get('content-type')).toBe(contentType);
  });

  it('멱등 키(Idempotency-Key)를 백엔드로 전달한다', async () => {
    stubBackend(new Response(null, { status: 200 }));

    await proxyToBackend(
      request('bunches', {
        method: 'POST',
        body: '{}',
        contentType: 'application/json',
        idempotencyKey: 'key-1',
        cookie: 'accessToken=a-1',
      }),
      ['bunches'],
    );

    expect(captured[0]?.headers.get('idempotency-key')).toBe('key-1');
  });

  it('UUID 형식의 요청 ID(X-Request-Id)만 백엔드로 전달하고 아니면 버린다', async () => {
    stubBackend(new Response(null, { status: 200 }));
    const id = 'b37d231c-5a60-4cf8-a83c-ae4b704154b7';

    await proxyToBackend(request('bunches/1', { requestId: id, cookie: 'accessToken=a-1' }), [
      'bunches',
      '1',
    ]);
    await proxyToBackend(
      request('bunches/1', { requestId: 'not-a-uuid', cookie: 'accessToken=a-1' }),
      ['bunches', '1'],
    );

    expect(captured[0]?.headers.get('x-request-id')).toBe(id);
    expect(captured[1]?.headers.has('x-request-id')).toBe(false);
  });

  it('백엔드 상태·본문은 그대로, Set-Cookie 같은 헤더는 버린다', async () => {
    const envelope =
      '{"success":false,"data":null,"error":{"code":"AUTH_001","message":"인증 필요"}}';
    stubBackend(
      new Response(envelope, {
        status: 401,
        headers: {
          'content-type': 'application/json',
          'set-cookie': 'session=leak',
          'x-internal': '1',
        },
      }),
    );

    const response = await proxyToBackend(request('members/me/profile'), [
      'members',
      'me',
      'profile',
    ]);

    expect(response.status).toBe(401);
    expect(await response.text()).toBe(envelope);
    expect(response.headers.get('content-type')).toBe('application/json');
    expect(response.headers.get('set-cookie')).toBeNull();
    expect(response.headers.get('x-internal')).toBeNull();
  });

  it('거부한 경로는 백엔드를 부르지 않고 404', async () => {
    stubBackend(new Response(null));

    const response = await proxyToBackend(request('auth/reissue'), ['auth', 'reissue']);

    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ code: 'BFF_NOT_FOUND' });
    expect(captured).toHaveLength(0);
  });

  it('백엔드 연결 실패는 502', async () => {
    stubBackend(new TypeError('fetch failed'));

    const response = await proxyToBackend(request('members/me/profile'), [
      'members',
      'me',
      'profile',
    ]);

    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({ code: 'BFF_UPSTREAM_UNAVAILABLE' });
  });

  describe('응답 대기 시간', () => {
    // 응답하지 않다가 BFF가 끊으면(abort) 연결 실패로 끝나는 백엔드
    const hangingBackend = () =>
      vi.stubGlobal(
        'fetch',
        vi.fn(
          (_input: URL, init: RequestInit) =>
            new Promise((_resolve, reject) => {
              init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
            }),
        ),
      );
    const settledWithin = async (response: Promise<Response>, ms: number) => {
      let done = false;
      void response.then(() => {
        done = true;
      });
      await vi.advanceTimersByTimeAsync(ms);
      return done;
    };

    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it('사진함 업로드는 10초를 넘어도 끊지 않고 55초에 끊는다(저장된 사진이 실패로 보이지 않게)', async () => {
      hangingBackend();
      const response = proxyToBackend(request('bunches/7/photos', { method: 'POST', body: 'x' }), [
        'bunches',
        '7',
        'photos',
      ]);

      expect(await settledWithin(response, 10_000)).toBe(false);
      expect(await settledWithin(response, 44_999)).toBe(false);
      expect(await settledWithin(response, 1)).toBe(true);
      expect((await response).status).toBe(502);
    });

    it('그 밖의 요청은 10초에 끊고 502', async () => {
      hangingBackend();
      const response = proxyToBackend(request('bunches/7/photos'), ['bunches', '7', 'photos']);

      expect(await settledWithin(response, 10_000)).toBe(true);
      expect((await response).status).toBe(502);
    });
  });

  it('API_BASE_URL에 경로가 있고 끝 /가 없어도 그 경로 아래로 보낸다', async () => {
    vi.stubEnv('API_BASE_URL', 'https://backend.example.com/svc');
    stubBackend(new Response(null, { status: 200 }));

    await proxyToBackend(request('members/me/profile'), ['members', 'me', 'profile']);

    expect(captured[0]?.url).toBe('https://backend.example.com/svc/api/v1/members/me/profile');
  });

  it('백엔드가 Cache-Control을 주지 않으면 저장 금지를 기본으로 붙인다', async () => {
    stubBackend(
      new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } }),
    );

    const response = await proxyToBackend(request('members/me/profile'), [
      'members',
      'me',
      'profile',
    ]);

    expect(response.headers.get('cache-control')).toBe('private, no-store');
  });
});

describe('로그인 상태 확인(members/me/onboarding)', () => {
  it('access 쿠키가 없으면 백엔드를 부르지 않고 바로 401 BFF_UNAUTHENTICATED', async () => {
    stubBackend(new Response('{}', { status: 200 }));

    const response = await proxyToBackend(request('members/me/onboarding'), [
      'members',
      'me',
      'onboarding',
    ]);

    expect(response.status).toBe(401);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(await response.json()).toMatchObject({ code: 'BFF_UNAUTHENTICATED' });
    expect(captured).toHaveLength(0);
  });

  it('GET이 아니면 access 쿠키가 없어도 백엔드로 전달한다', async () => {
    stubBackend(new Response('{}', { status: 401 }));

    await proxyToBackend(request('members/me/onboarding', { method: 'POST', body: '{}' }), [
      'members',
      'me',
      'onboarding',
    ]);

    expect(captured).toHaveLength(1);
  });

  it('access 쿠키가 있으면 평소처럼 백엔드로 전달한다', async () => {
    stubBackend(new Response('{"success":true}', { status: 200 }));

    const response = await proxyToBackend(
      request('members/me/onboarding', { cookie: 'accessToken=token' }),
      ['members', 'me', 'onboarding'],
    );

    expect(response.status).toBe(200);
    expect(captured).toHaveLength(1);
    expect(captured[0]?.headers.get('authorization')).toBe('Bearer token');
  });

  it('다른 경로는 access 쿠키가 없어도 백엔드로 전달한다(공개 API)', async () => {
    stubBackend(new Response('{}', { status: 200 }));

    await proxyToBackend(request('invitations/abc'), ['invitations', 'abc']);

    expect(captured).toHaveLength(1);
  });
});
