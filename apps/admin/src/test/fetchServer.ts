// 테스트용 HTTP 경계 흉내. fetch만 바꿔 실제 요청 도구(requestData)·스키마 검사·변환을 그대로 거치게 함
// 경로마다 서버 모양 응답(envelope)을 정하고, 흉내 없이 나간 요청은 기록해 테스트가 실패로 볼 수 있게 함
import { vi } from 'vitest';

type Reply = { status: number; body: unknown };

export type FetchCall = {
  method: string;
  /** `/api/` 뒤 경로(예: `v1/admin/reports/1030`) */
  path: string;
  searchParams: Record<string, string>;
  /** JSON 본문 또는 multipart면 FormData */
  body: unknown;
};

type Handler = (call: FetchCall & { params: Record<string, string> }) => unknown;

type Route = { method: string; pattern: string; handler: Handler };

const API_PREFIX = '/api/';
const REPLY = Symbol('reply');

/** 성공 envelope */
export const ok = (data: unknown): Reply & { [REPLY]: true } => ({
  [REPLY]: true,
  status: 200,
  body: { success: true, data, error: null },
});

/** 실패 envelope(서버·BFF 오류 모양) */
export const fail = (
  status: number,
  code: string,
  message = '오류',
): Reply & { [REPLY]: true } => ({
  [REPLY]: true,
  status,
  body: { success: false, data: null, error: { code, message, detail: null } },
});

const isReply = (value: unknown): value is Reply =>
  typeof value === 'object' && value !== null && REPLY in value;

// 「v1/admin/reports/:id」 같은 패턴. :이름 조각은 params로
const match = (pattern: string, path: string) => {
  const want = pattern.split('/');
  const got = path.split('/');
  if (want.length !== got.length) return null;
  const params: Record<string, string> = {};
  for (const [index, part] of want.entries()) {
    const actual = got[index] ?? '';
    if (part.startsWith(':')) params[part.slice(1)] = decodeURIComponent(actual);
    else if (part !== actual) return null;
  }
  return params;
};

const readBody = async (request: Request): Promise<unknown> => {
  const type = request.headers.get('content-type') ?? '';
  if (type.startsWith('multipart/form-data')) return request.formData();
  const text = await request.text();
  return text ? (JSON.parse(text) as unknown) : undefined;
};

/**
 * fetch 흉내 설치. 핸들러는 data(성공으로 감쌈, 값 없으면 null)나 ok()/fail()을 돌려줌. 나중에 등록한 것이 먼저
 * 테스트마다 새로 설치하고(beforeEach), 끝나면 `unhandled`가 비었는지 확인
 */
export function installFetchServer() {
  const routes: Route[] = [];
  const calls: FetchCall[] = [];
  const unhandled: string[] = [];

  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init);
    const url = new URL(request.url);
    const path = url.pathname.startsWith(API_PREFIX)
      ? url.pathname.slice(API_PREFIX.length)
      : url.pathname;
    const call: FetchCall = {
      method: request.method.toUpperCase(),
      path,
      searchParams: Object.fromEntries(url.searchParams),
      body: undefined,
    };
    // 본문을 읽기 전에 기록(동시에 나간 요청의 기록 순서가 보낸 순서와 같게)
    calls.push(call);
    try {
      call.body = await readBody(request);
      for (const route of routes) {
        if (route.method !== call.method) continue;
        const params = match(route.pattern, path);
        if (!params) continue;
        const result = await route.handler({ ...call, params });
        // 픽스처 조회가 빗나간 경우를 성공으로 숨기지 않음. 값 없는 성공은 null로 돌려줌
        if (result === undefined) throw new Error('핸들러가 undefined를 돌려줌');
        const reply = isReply(result) ? result : ok(result);
        return Response.json(reply.body, { status: reply.status });
      }
      unhandled.push(`${call.method} ${path}`);
    } catch (error) {
      // 핸들러 예외·본문 해석 실패도 네트워크 오류로 숨지 않게 기록
      unhandled.push(`${call.method} ${path} (흉내 오류: ${String(error)})`);
    }
    const reply = fail(500, 'TEST_UNMOCKED', '테스트에서 흉내 내지 않은 요청');
    return Response.json(reply.body, { status: reply.status });
  });

  return {
    on(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', pattern: string, handler: Handler) {
      routes.unshift({ method, pattern, handler });
    },
    /** 이 경로·method로 나간 요청들 */
    callsTo(method: string, pattern: string) {
      return calls.filter((call) => call.method === method && match(pattern, call.path) !== null);
    },
    calls,
    unhandled,
  };
}

export type FetchServer = ReturnType<typeof installFetchServer>;
