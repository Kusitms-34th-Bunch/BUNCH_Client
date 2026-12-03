import { test as base, expect, type Page, type Request } from '@playwright/test';

// E2E는 실제 백엔드 없이 뜸. 화면이 부르는 같은 출처 BFF(`/api/*`)를 서버 모양 envelope로 흉내 냄

export type Reply = { status: number; json: unknown };
export type ApiHandler = (request: Request, url: URL) => Reply | Promise<Reply>;

export const ok = (data: unknown = null): Reply => ({
  status: 200,
  json: { success: true, data, error: null },
});

export const fail = (status: number, code: string, message: string): Reply => ({
  status,
  json: { success: false, data: null, error: { code, message, detail: null } },
});

export const ADMIN_ME = '/api/v1/admin/me';
export const PENDING_COUNT = '/api/v1/admin/reports/pending-count';

export const ADMIN_PROFILE = { username: 'bunch-admin', profileImageUrl: null };

type MockRoute = { method: string; path: string | RegExp; handler: ApiHandler };

export type AdminApi = {
  /** 나중에 등록한 흉내가 먼저 적용(기본 흉내 덮어쓰기용) */
  on: (method: string, path: string | RegExp, handler: ApiHandler) => void;
  /** 흉내 없이 들어온 BFF 요청(「GET /api/…」) */
  unhandled: string[];
};

const matches = (path: string | RegExp, pathname: string) =>
  typeof path === 'string' ? path === pathname : path.test(pathname);

/** 로그인한 관리자(내 정보)와 사이드바 「접수」 건수를 기본으로 흉내 냄 */
const installAdminApi = async (page: Page): Promise<AdminApi> => {
  const routes: MockRoute[] = [
    { method: 'GET', path: ADMIN_ME, handler: () => ok(ADMIN_PROFILE) },
    { method: 'GET', path: PENDING_COUNT, handler: () => ok({ count: 0 }) },
  ];
  const unhandled: string[] = [];
  // 앱 소스(`/src/api/…`)는 건드리지 않게 경로가 `/api/`로 시작하는 요청만(출처는 보지 않음, 다른 출처의 /api/도 흉내 대상)
  await page.route(
    (url) => url.pathname.startsWith('/api/'),
    async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const found = routes.find(
        (item) => item.method === request.method() && matches(item.path, url.pathname),
      );
      if (!found) {
        unhandled.push(`${request.method()} ${url.pathname}`);
        await route.fulfill(fail(500, 'E2E_UNMOCKED', 'E2E에서 흉내 내지 않은 요청'));
        return;
      }
      await route.fulfill(await found.handler(request, url));
    },
  );
  return {
    on: (method, path, handler) => routes.unshift({ method, path, handler }),
    unhandled,
  };
};

/**
 * 흉내 낸 BFF가 붙은 test. 끝날 때 흉내 없이 나간 요청이 없는지 확인
 * auto: adminApi를 꺼내 쓰지 않는 테스트도 실제 dev 서버 BFF로 요청이 새지 않게 항상 붙임
 */
export const test = base.extend<{ adminApi: AdminApi }>({
  adminApi: [
    async ({ page }, use) => {
      const api = await installAdminApi(page);
      await use(api);
      await page.unrouteAll({ behavior: 'ignoreErrors' });
      expect(api.unhandled, '흉내 내지 않은 BFF 요청').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
