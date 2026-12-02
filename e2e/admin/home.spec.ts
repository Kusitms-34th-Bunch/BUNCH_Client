import { expect, test, type Page } from '@playwright/test';

// E2E는 실제 백엔드 없이 뜸. 로그인한 상태는 브라우저에서 BFF의 내 정보 응답만 흉내 냄(관리 화면 데이터는 아직 가짜 요청)
const signIn = (page: Page) =>
  page.route('**/api/v1/admin/me', (route) =>
    route.fulfill({
      json: {
        success: true,
        data: { username: 'bunch-admin', profileImageUrl: null },
        error: null,
      },
    }),
  );

// 로그인하지 않은 상태(BFF가 쿠키 없음으로 주는 401). 백엔드 주소 설정 여부와 관계없이 같은 분기를 타게 고정
const signedOut = (page: Page) =>
  page.route('**/api/v1/admin/me', (route) =>
    route.fulfill({
      status: 401,
      json: {
        success: false,
        data: null,
        error: { code: 'BFF_UNAUTHENTICATED', message: '인증이 필요합니다.', detail: null },
      },
    }),
  );

test('로그인하지 않으면 관리 화면 대신 로그인 화면으로 보낸다', async ({ page }) => {
  await signedOut(page);
  await page.goto('/reports');

  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('heading', { level: 1, name: '로그인' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: '관리 메뉴' })).toHaveCount(0);
});

test('로그인했으면 첫 화면은 신고 조회 및 처리이고 사이드바에 계정명을 그린다', async ({
  page,
}) => {
  await signIn(page);
  await page.goto('/');

  await expect(page).toHaveURL(/\/reports$/);
  await expect(page.getByRole('heading', { level: 1, name: '신고 조회・처리' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: '관리 메뉴' })).toBeVisible();
  await expect(page.getByText('bunch-admin')).toBeVisible();
});

test('로그인한 상태로 로그인 화면에 오면 첫 화면으로 보낸다', async ({ page }) => {
  await signIn(page);
  await page.goto('/login');

  await expect(page).toHaveURL(/\/reports$/);
});
