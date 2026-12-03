// 어드민 BFF(Web 표준 Request → Response). Vercel 함수(`api/[...path].ts`)와 로컬 Vite 개발 서버(`server/vitePlugin.ts`)가 같은 코드를 씀
// 백엔드는 어드민 토큰을 응답 본문(Bearer)으로 주고 브라우저 허용(CORS)을 열지 않아, 토큰을 httpOnly 쿠키에 담고 요청을 대신 보냄
// 결정: docs/decisions/records/039-admin-bff-on-vercel.md
// Vercel 함수가 거치는 파일이라 상대 import에 .js 필요(api/[...path].ts 참고)
import { PlaceSearchFailedError, searchKakaoPlaces } from './placeSearch.js';

/** 어드민 토큰 쿠키 이름(web의 `accessToken`과 겹치지 않게) */
export const ADMIN_TOKEN_COOKIE = 'bunch_admin_access';

export type BffEnv = {
  /** 백엔드 주소(서버 전용, 예: https://dev.bunch.kr). 없으면 503 */
  apiBaseUrl: string | undefined;
  /** 카카오 REST API 키(서버 전용, 장소 검색). 없으면 장소 검색만 503 */
  kakaoRestApiKey?: string | undefined;
};

const BACKEND_ADMIN_PREFIX = '/api/v1/admin/';
const LOGIN_PATH = '/api/auth/login';
const LOGOUT_PATH = '/api/auth/logout';
const PLACE_SEARCH_PATH = '/api/places/search';
// 장소 검색어 길이(서버 검색어 한도와 같게 50자, 빈 검색어는 화면이 보내지 않음)
const MAX_PLACE_QUERY_LENGTH = 50;
// 응답 헤더를 받을 때까지만 기다림(큰 본문 전송 중간에 끊지 않게)
const TIMEOUT_MS = 10_000;
// 본문 해석에 필요한 헤더만 주고받음(브라우저 쿠키는 백엔드로, 백엔드 Set-Cookie는 브라우저로 넘기지 않음)
const FORWARDED_REQUEST_HEADERS = ['accept', 'content-type'];
const FORWARDED_RESPONSE_HEADERS = ['content-type', 'content-disposition'];

const NO_STORE = { 'cache-control': 'private, no-store' } as const;

/** BFF가 직접 만드는 오류(백엔드 응답과 같은 envelope 모양, 화면의 오류 해석을 하나로) */
const errorResponse = (status: number, code: string, message: string, headers?: HeadersInit) =>
  Response.json(
    { success: false, data: null, error: { code, message, detail: null } },
    { status, headers: { ...NO_STORE, ...headers } },
  );

const readCookie = (request: Request, name: string) => {
  const header = request.headers.get('cookie');
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key !== name) continue;
    // 깨진 값(`%E0` 등)은 쿠키가 없는 것으로(처리하지 않은 예외로 500이 나지 않게)
    try {
      return decodeURIComponent(rest.join('='));
    } catch {
      return undefined;
    }
  }
  return undefined;
};

// 운영(https)은 Secure, 로컬 http 개발 서버에서도 저장되게 요청 프로토콜 기준
const cookieAttributes = (request: Request) =>
  ['Path=/', 'HttpOnly', 'SameSite=Strict', new URL(request.url).protocol === 'https:' && 'Secure']
    .filter(Boolean)
    .join('; ');

// 만료는 백엔드가 정함(1시간 동안 요청이 없으면 만료, 9.1 로그인 API). 쿠키는 브라우저를 닫으면 사라지는 세션 쿠키
const setTokenCookie = (request: Request, token: string) =>
  `${ADMIN_TOKEN_COOKIE}=${encodeURIComponent(token)}; ${cookieAttributes(request)}`;

const clearTokenCookie = (request: Request) =>
  `${ADMIN_TOKEN_COOKIE}=; Max-Age=0; ${cookieAttributes(request)}`;

/**
 * 다른 사이트에서 온 상태 변경 요청(CSRF 방어). 백엔드는 Origin 검사를 하지 않음
 * `Sec-Fetch-Site`가 있으면 그것으로, 없으면 `Origin`이 요청 주소와 같은지로 판단(둘 다 없으면 막음)
 */
const isCrossSiteMutation = (request: Request) => {
  if (request.method === 'GET' || request.method === 'HEAD') return false;
  const site = request.headers.get('sec-fetch-site');
  if (site) return site !== 'same-origin';
  const origin = request.headers.get('origin');
  return origin === null || origin !== new URL(request.url).origin;
};

// 어드민 API 경로 조각은 영문·숫자·`_`·`-`만(리소스 이름과 ID). `%`·`;`·`.`을 통째로 막아
// 인코딩(`%61uth`)·경로 파라미터(`auth;x`)·`..`로 아래 검사를 비껴가지 못하게 함
const SAFE_SEGMENT = /^[A-Za-z0-9_-]+$/;

/**
 * 브라우저 경로 → 백엔드 경로. 어드민 API(`/api/v1/admin/…`)만 허용하고 허용 문자 밖의 조각은 막음(열린 프록시·경로 조작 방지)
 * 인증 경로는 쿠키를 다뤄야 해서 `/api/auth/*`만 씀
 */
export const toBackendPath = (pathname: string): string | undefined => {
  if (!pathname.startsWith(BACKEND_ADMIN_PREFIX)) return undefined;
  const segments = pathname.slice(BACKEND_ADMIN_PREFIX.length).split('/');
  if (!segments.every((segment) => SAFE_SEGMENT.test(segment))) return undefined;
  // 어드민 인증 API는 쿠키를 다루는 `/api/auth/*`로만
  if (segments[0]?.toLowerCase() === 'auth') return undefined;
  return BACKEND_ADMIN_PREFIX + segments.join('/');
};

const backendFetch = async (
  env: BffEnv,
  path: string,
  init: { method: string; headers: Headers; body?: BodyInit | null; search?: string },
) => {
  if (!env.apiBaseUrl) return errorResponse(503, 'BFF_NOT_CONFIGURED', '서버 설정이 필요합니다.');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(new URL(path + (init.search ?? ''), env.apiBaseUrl), {
      method: init.method,
      headers: init.headers,
      body: init.body ?? null,
      signal: controller.signal,
      // 스트림 본문(multipart 등)을 그대로 넘김
      ...(init.body instanceof ReadableStream ? { duplex: 'half' } : {}),
      redirect: 'manual',
    });
  } catch {
    return errorResponse(502, 'BFF_UPSTREAM_UNAVAILABLE', '서버에 연결하지 못했어요.');
  } finally {
    clearTimeout(timer);
  }
};

const forwardedHeaders = (request: Request) => {
  const headers = new Headers();
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  return headers;
};

// 백엔드 응답을 브라우저로(상태·본문 그대로, 필요한 헤더만). 401이면 쿠키를 지움(만료·로그아웃된 토큰)
const relay = (request: Request, upstream: Response) => {
  const headers = new Headers(NO_STORE);
  for (const name of FORWARDED_RESPONSE_HEADERS) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }
  if (upstream.status === 401) headers.append('set-cookie', clearTokenCookie(request));
  return new Response(upstream.body, { status: upstream.status, headers });
};

type LoginEnvelope = {
  success?: unknown;
  data?: { accessToken?: unknown; username?: unknown; profileImageUrl?: unknown } | null;
};

/** 로그인: 성공하면 토큰은 쿠키로만 주고 응답 본문에서 지움(브라우저 코드가 토큰을 보지 않게) */
const login = async (request: Request, env: BffEnv) => {
  if (request.method !== 'POST')
    return errorResponse(405, 'BFF_METHOD_NOT_ALLOWED', '지원하지 않는 요청입니다.');
  const upstream = await backendFetch(env, '/api/v1/admin/auth/login', {
    method: 'POST',
    headers: forwardedHeaders(request),
    body: await request.text(),
  });
  if (!upstream.ok) return relay(request, upstream);
  const body = (await upstream.json().catch(() => null)) as LoginEnvelope | null;
  const token = body?.data?.accessToken;
  const username = body?.data?.username;
  const profileImageUrl = body?.data?.profileImageUrl;
  if (
    body?.success !== true ||
    typeof token !== 'string' ||
    token === '' ||
    typeof username !== 'string'
  ) {
    return errorResponse(502, 'BFF_INVALID_UPSTREAM', '응답 형식이 올바르지 않아요.');
  }
  // 화면에 필요한 필드만 골라 넘김(백엔드가 필드를 늘려도 그대로 노출되지 않게)
  const profile = {
    username,
    profileImageUrl: typeof profileImageUrl === 'string' ? profileImageUrl : null,
  };
  return Response.json(
    { success: true, data: profile, error: null },
    { headers: { ...NO_STORE, 'set-cookie': setTokenCookie(request, token) } },
  );
};

/** 로그아웃: 백엔드 세션을 끝내고(실패해도) 쿠키는 늘 지움 */
const logout = async (request: Request, env: BffEnv) => {
  if (request.method !== 'POST')
    return errorResponse(405, 'BFF_METHOD_NOT_ALLOWED', '지원하지 않는 요청입니다.');
  const token = readCookie(request, ADMIN_TOKEN_COOKIE);
  if (token) {
    const headers = new Headers({ authorization: `Bearer ${token}` });
    const upstream = await backendFetch(env, '/api/v1/admin/auth/logout', {
      method: 'POST',
      headers,
    });
    // 결과는 쓰지 않지만 본문을 취소해 백엔드 연결을 바로 놓아 줌(헤더를 받은 뒤엔 타이머가 끊지 못함). 취소가 실패해도 쿠키는 지움
    await upstream.body?.cancel().catch(() => undefined);
  }
  return Response.json(
    { success: true, data: null, error: null },
    { headers: { ...NO_STORE, 'set-cookie': clearTokenCookie(request) } },
  );
};

/** 어드민 API 중계: 쿠키의 토큰을 Bearer로 붙여 보냄. 토큰이 없으면 백엔드를 거치지 않고 401 */
const proxy = async (request: Request, env: BffEnv, path: string) => {
  const token = readCookie(request, ADMIN_TOKEN_COOKIE);
  if (!token) return errorResponse(401, 'BFF_UNAUTHENTICATED', '인증이 필요합니다.');
  const headers = forwardedHeaders(request);
  headers.set('authorization', `Bearer ${token}`);
  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  const upstream = await backendFetch(env, path, {
    method: request.method,
    headers,
    body: hasBody ? request.body : null,
    search: new URL(request.url).search,
  });
  return relay(request, upstream);
};

/**
 * 장소 검색(기능명세 9.4.8): 브라우저에 카카오 키를 두지 않으려고 BFF가 카카오 로컬 키워드 검색을 대신 부름
 * 쿠키만 흉내 내 카카오 호출량을 쓰지 못하게, 백엔드가 인정하는 어드민 토큰인지(`/api/v1/admin/me`) 먼저 확인
 */
const placeSearch = async (request: Request, env: BffEnv) => {
  if (request.method !== 'GET')
    return errorResponse(405, 'BFF_METHOD_NOT_ALLOWED', '지원하지 않는 요청입니다.');
  const token = readCookie(request, ADMIN_TOKEN_COOKIE);
  if (!token) return errorResponse(401, 'BFF_UNAUTHENTICATED', '인증이 필요합니다.');
  const query = (new URL(request.url).searchParams.get('q') ?? '').trim();
  if (query === '' || query.length > MAX_PLACE_QUERY_LENGTH) {
    return errorResponse(400, 'BFF_INVALID_QUERY', '검색어를 확인해 주세요.');
  }
  if (!env.kakaoRestApiKey) {
    return errorResponse(503, 'BFF_NOT_CONFIGURED', '서버 설정이 필요합니다.');
  }
  const me = await backendFetch(env, '/api/v1/admin/me', {
    method: 'GET',
    headers: new Headers({ authorization: `Bearer ${token}`, accept: 'application/json' }),
  });
  // 결과 본문은 쓰지 않음(연결을 바로 놓아 줌). 401·실패는 백엔드 응답을 그대로 넘겨 화면이 같은 규칙으로 처리
  if (!me.ok) return relay(request, me);
  await me.body?.cancel().catch(() => undefined);
  try {
    const places = await searchKakaoPlaces(query, env.kakaoRestApiKey, request.signal);
    return Response.json({ success: true, data: { places }, error: null }, { headers: NO_STORE });
  } catch (error) {
    if (!(error instanceof PlaceSearchFailedError)) throw error;
    return errorResponse(502, 'BFF_PLACE_SEARCH_FAILED', '장소 검색에 실패했어요.');
  }
};

/** BFF 진입점. `/api/` 아래 요청만 받음 */
export const handleBffRequest = async (request: Request, env: BffEnv): Promise<Response> => {
  if (isCrossSiteMutation(request)) {
    return errorResponse(403, 'BFF_CROSS_SITE', '허용되지 않는 요청입니다.');
  }
  const { pathname } = new URL(request.url);
  if (pathname === LOGIN_PATH) return login(request, env);
  if (pathname === LOGOUT_PATH) return logout(request, env);
  if (pathname === PLACE_SEARCH_PATH) return placeSearch(request, env);
  const path = toBackendPath(pathname);
  if (!path) return errorResponse(404, 'BFF_NOT_FOUND', '지원하지 않는 경로입니다.');
  return proxy(request, env, path);
};
