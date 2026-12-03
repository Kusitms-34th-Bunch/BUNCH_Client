// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ADMIN_TOKEN_COOKIE, handleBffRequest, toBackendPath } from './bff';

const ENV = { apiBaseUrl: 'https://backend.test' };
const ORIGIN = 'http://localhost:5173';

const envelope = (data: unknown, status = 200) =>
  Response.json({ success: status < 400, data, error: null }, { status });

const request = (path: string, init: RequestInit & { cookie?: string } = {}) => {
  const headers = new Headers(init.headers);
  if (init.cookie) headers.set('cookie', init.cookie);
  return new Request(`${ORIGIN}${path}`, { ...init, headers });
};

// 같은 출처에서 보낸 바꾸는 요청(브라우저가 붙이는 헤더)
const sameOrigin = { 'sec-fetch-site': 'same-origin', 'content-type': 'application/json' };

const fetchMock = vi.fn<typeof fetch>();
vi.stubGlobal('fetch', fetchMock);

afterEach(() => {
  fetchMock.mockReset();
});

describe('handleBffRequest 로그인·로그아웃', () => {
  it('로그인에 성공하면 토큰을 httpOnly 쿠키로만 주고 본문에서 지운다', async () => {
    fetchMock.mockResolvedValueOnce(
      envelope({ accessToken: 'secret-token', username: 'admin', profileImageUrl: null }),
    );
    const response = await handleBffRequest(
      request('/api/auth/login', {
        method: 'POST',
        headers: sameOrigin,
        body: JSON.stringify({ username: 'admin', password: 'pw' }),
      }),
      ENV,
    );

    expect(response.status).toBe(200);
    const body = (await response.json()) as { data: Record<string, unknown> };
    expect(body.data).toEqual({ username: 'admin', profileImageUrl: null });
    const cookie = response.headers.get('set-cookie') ?? '';
    expect(cookie).toContain(`${ADMIN_TOKEN_COOKIE}=secret-token`);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Strict');
    // 로컬 http에서는 Secure 없이(저장되게)
    expect(cookie).not.toContain('Secure');
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url instanceof URL ? url.href : url).toBe(
      'https://backend.test/api/v1/admin/auth/login',
    );
    expect(init?.method).toBe('POST');
  });

  it('https 요청이면 쿠키에 Secure를 붙인다', async () => {
    fetchMock.mockResolvedValueOnce(envelope({ accessToken: 't', username: 'a' }));
    const response = await handleBffRequest(
      new Request('https://admin.bunch.kr/api/auth/login', {
        method: 'POST',
        headers: sameOrigin,
        body: '{}',
      }),
      ENV,
    );
    expect(response.headers.get('set-cookie')).toContain('Secure');
  });

  it('로그인이 틀리면(401) 상태와 본문을 그대로 넘기고 쿠키를 주지 않는다', async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({ success: false, data: null, error: { code: 'ADMIN_001' } }, { status: 401 }),
    );
    const response = await handleBffRequest(
      request('/api/auth/login', { method: 'POST', headers: sameOrigin, body: '{}' }),
      ENV,
    );
    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ error: { code: 'ADMIN_001' } });
    // 401이라 쿠키를 지우는 Set-Cookie만(새 토큰은 없음)
    expect(response.headers.get('set-cookie') ?? '').not.toContain(`${ADMIN_TOKEN_COOKIE}=t`);
  });

  it('로그아웃은 백엔드에 토큰을 보내고, 결과와 관계없이 쿠키를 지운다', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 500 }));
    const response = await handleBffRequest(
      request('/api/auth/logout', {
        method: 'POST',
        headers: sameOrigin,
        cookie: `${ADMIN_TOKEN_COOKIE}=old-token`,
      }),
      ENV,
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('set-cookie')).toContain('Max-Age=0');
    const [, init] = fetchMock.mock.calls[0] ?? [];
    expect(new Headers(init?.headers).get('authorization')).toBe('Bearer old-token');
  });

  it('로그아웃 백엔드 응답 본문은 읽지 않고 취소한다(연결을 바로 놓아 줌)', async () => {
    const upstream = new Response('{"success":true,"data":null,"error":null}');
    const cancel = vi.spyOn(upstream.body!, 'cancel');
    fetchMock.mockResolvedValueOnce(upstream);
    const response = await handleBffRequest(
      request('/api/auth/logout', {
        method: 'POST',
        headers: sameOrigin,
        cookie: `${ADMIN_TOKEN_COOKIE}=old-token`,
      }),
      ENV,
    );
    expect(cancel).toHaveBeenCalledOnce();
    expect(response.headers.get('set-cookie')).toContain('Max-Age=0');
  });
});

describe('handleBffRequest 중계', () => {
  it('쿠키의 토큰을 Bearer로 붙이고, 브라우저 쿠키는 넘기지 않는다', async () => {
    fetchMock.mockResolvedValueOnce(envelope({ username: 'admin' }));
    const response = await handleBffRequest(
      request('/api/v1/admin/me?x=1', { cookie: `${ADMIN_TOKEN_COOKIE}=tok; other=1` }),
      ENV,
    );
    expect(response.status).toBe(200);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url instanceof URL ? url.href : url).toBe('https://backend.test/api/v1/admin/me?x=1');
    const headers = new Headers(init?.headers);
    expect(headers.get('authorization')).toBe('Bearer tok');
    expect(headers.get('cookie')).toBeNull();
  });

  it('토큰이 없으면 백엔드를 부르지 않고 401', async () => {
    const response = await handleBffRequest(request('/api/v1/admin/me'), ENV);
    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ error: { code: 'BFF_UNAUTHENTICATED' } });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('백엔드가 401이면(만료·로그아웃된 토큰) 쿠키를 지운다', async () => {
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 401 }));
    const response = await handleBffRequest(
      request('/api/v1/admin/me', { cookie: `${ADMIN_TOKEN_COOKIE}=expired` }),
      ENV,
    );
    expect(response.status).toBe(401);
    expect(response.headers.get('set-cookie')).toContain('Max-Age=0');
  });

  it('어드민 API 밖·인증 API 직접 호출·경로 조작은 404', async () => {
    for (const path of [
      '/api/v1/members/me',
      '/api/v1/admin/auth/login',
      '/api/v1/admin/%2e%2e/members',
      '/api/other',
    ]) {
      const response = await handleBffRequest(
        request(path, { cookie: `${ADMIN_TOKEN_COOKIE}=tok` }),
        ENV,
      );
      expect(response.status, path).toBe(404);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('다른 사이트에서 온 바꾸는 요청은 막는다(Sec-Fetch-Site, 없으면 Origin)', async () => {
    const crossSite = await handleBffRequest(
      request('/api/v1/admin/spots/1/stop', {
        method: 'POST',
        headers: { 'sec-fetch-site': 'cross-site' },
        cookie: `${ADMIN_TOKEN_COOKIE}=tok`,
      }),
      ENV,
    );
    expect(crossSite.status).toBe(403);

    const otherOrigin = await handleBffRequest(
      request('/api/auth/logout', { method: 'POST', headers: { origin: 'https://evil.test' } }),
      ENV,
    );
    expect(otherOrigin.status).toBe(403);

    const sameOriginWithoutFetchSite = await handleBffRequest(
      request('/api/auth/logout', { method: 'POST', headers: { origin: ORIGIN } }),
      ENV,
    );
    expect(sameOriginWithoutFetchSite.status).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('백엔드 주소가 없으면 503, 연결하지 못하면 502', async () => {
    const notConfigured = await handleBffRequest(
      request('/api/v1/admin/me', { cookie: `${ADMIN_TOKEN_COOKIE}=tok` }),
      { apiBaseUrl: undefined },
    );
    expect(notConfigured.status).toBe(503);

    fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'));
    const unreachable = await handleBffRequest(
      request('/api/v1/admin/me', { cookie: `${ADMIN_TOKEN_COOKIE}=tok` }),
      ENV,
    );
    expect(unreachable.status).toBe(502);
  });
});

describe('toBackendPath', () => {
  it('어드민 API 경로만 그대로 돌려준다', () => {
    expect(toBackendPath('/api/v1/admin/reports/12/actions')).toBe(
      '/api/v1/admin/reports/12/actions',
    );
    expect(toBackendPath('/api/v1/admin/')).toBeUndefined();
    expect(toBackendPath('/api/v1/admin/Auth/logout')).toBeUndefined();
  });

  it('인코딩·경로 파라미터·점으로 인증 API 차단을 비껴가지 못한다', () => {
    for (const path of [
      '/api/v1/admin/%61uth/login',
      '/api/v1/admin/auth;x/login',
      '/api/v1/admin/reports/..',
      '/api/v1/admin/reports//12',
      '/api/v1/admin/reports/12.json',
    ]) {
      expect(toBackendPath(path), path).toBeUndefined();
    }
  });
});

describe('handleBffRequest 본문·예외 응답', () => {
  it('바꾸는 요청은 method·본문·content-type을 그대로 넘긴다', async () => {
    fetchMock.mockResolvedValueOnce(envelope(null));
    const response = await handleBffRequest(
      request('/api/v1/admin/reports/12/actions', {
        method: 'POST',
        headers: sameOrigin,
        body: JSON.stringify({ action: 'SUSPEND' }),
        cookie: `${ADMIN_TOKEN_COOKIE}=tok`,
      }),
      ENV,
    );
    expect(response.status).toBe(200);
    const [, init] = fetchMock.mock.calls[0] ?? [];
    expect(init?.method).toBe('POST');
    expect(new Headers(init?.headers).get('content-type')).toBe('application/json');
    expect(await new Response(init?.body).text()).toBe(JSON.stringify({ action: 'SUSPEND' }));
  });

  it('로그인 성공 응답에 토큰이 없으면 502이고 쿠키를 주지 않는다', async () => {
    fetchMock.mockResolvedValueOnce(envelope({ username: 'admin', profileImageUrl: null }));
    const response = await handleBffRequest(
      request('/api/auth/login', { method: 'POST', headers: sameOrigin, body: '{}' }),
      ENV,
    );
    expect(response.status).toBe(502);
    expect(response.headers.get('set-cookie')).toBeNull();
  });

  it('인증 경로에 GET은 405', async () => {
    const response = await handleBffRequest(request('/api/auth/login'), ENV);
    expect(response.status).toBe(405);
  });

  it('깨진 쿠키 값은 쿠키가 없는 것으로 보고 401', async () => {
    const response = await handleBffRequest(
      request('/api/v1/admin/me', { cookie: `${ADMIN_TOKEN_COOKIE}=%E0` }),
      ENV,
    );
    expect(response.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('handleBffRequest 장소 검색', () => {
  const KAKAO_ENV = { ...ENV, kakaoRestApiKey: 'kakao-key' };
  const cookie = `${ADMIN_TOKEN_COOKIE}=secret-token`;
  const kakaoBody = {
    documents: [
      {
        id: '123',
        place_name: '플로디스튜디오',
        category_name: '문화,예술 > 공방',
        address_name: '서울 성동구 성수동',
        road_address_name: '서울 성동구 서울숲길 1',
      },
      // id·주소가 없는 결과는 고를 수 없어 뺌
      { id: '', place_name: '이름만', address_name: '' },
    ],
  };

  it('어드민 토큰을 백엔드로 확인한 뒤 카카오 키로 검색하고, 키·토큰은 응답에 넣지 않는다', async () => {
    fetchMock
      .mockResolvedValueOnce(envelope({ username: 'admin' }))
      .mockResolvedValueOnce(Response.json(kakaoBody));
    const response = await handleBffRequest(
      request('/api/places/search?q=%ED%94%8C%EB%A1%9C%EB%94%94', { cookie }),
      KAKAO_ENV,
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      success: true,
      data: {
        places: [
          {
            provider: 'kakao',
            externalId: '123',
            name: '플로디스튜디오',
            category: '공방',
            address: '서울 성동구 서울숲길 1',
          },
        ],
      },
      error: null,
    });
    // BFF는 fetch에 URL 객체를 넘김
    const [meUrl, meInit] = fetchMock.mock.calls[0] ?? [];
    expect(meUrl).toEqual(new URL('https://backend.test/api/v1/admin/me'));
    expect(new Headers(meInit?.headers).get('authorization')).toBe('Bearer secret-token');
    const [kakaoUrl, kakaoInit] = fetchMock.mock.calls[1] ?? [];
    expect(kakaoUrl instanceof URL ? kakaoUrl.searchParams.get('query') : null).toBe('플로디');
    expect(new Headers(kakaoInit?.headers).get('authorization')).toBe('KakaoAK kakao-key');
    expect(response.headers.get('cache-control')).toContain('no-store');
  });

  it('쿠키가 없으면 401, 백엔드가 토큰을 인정하지 않으면 401을 넘기고 쿠키를 지우며 카카오를 부르지 않는다', async () => {
    const noCookie = await handleBffRequest(request('/api/places/search?q=a'), KAKAO_ENV);
    expect(noCookie.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();

    fetchMock.mockResolvedValueOnce(envelope(null, 401));
    const expired = await handleBffRequest(
      request('/api/places/search?q=a', { cookie }),
      KAKAO_ENV,
    );
    expect(expired.status).toBe(401);
    expect(expired.headers.get('set-cookie')).toContain('Max-Age=0');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('검색어가 비거나 50자를 넘으면 400, 키가 없으면 503, GET이 아니면 405(모두 백엔드·카카오를 부르지 않음)', async () => {
    const empty = await handleBffRequest(
      request('/api/places/search?q=%20', { cookie }),
      KAKAO_ENV,
    );
    expect(empty.status).toBe(400);
    const long = await handleBffRequest(
      request(`/api/places/search?q=${'a'.repeat(51)}`, { cookie }),
      KAKAO_ENV,
    );
    expect(long.status).toBe(400);
    const noKey = await handleBffRequest(request('/api/places/search?q=a', { cookie }), ENV);
    expect(noKey.status).toBe(503);
    const post = await handleBffRequest(
      request('/api/places/search?q=a', { method: 'POST', cookie, headers: sameOrigin }),
      KAKAO_ENV,
    );
    expect(post.status).toBe(405);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('카카오가 실패하면 502', async () => {
    fetchMock
      .mockResolvedValueOnce(envelope({ username: 'admin' }))
      .mockResolvedValueOnce(new Response('error', { status: 500 }));
    const response = await handleBffRequest(
      request('/api/places/search?q=a', { cookie }),
      KAKAO_ENV,
    );
    expect(response.status).toBe(502);
    expect((await response.json()) as unknown).toMatchObject({
      error: { code: 'BFF_PLACE_SEARCH_FAILED' },
    });
  });
});
