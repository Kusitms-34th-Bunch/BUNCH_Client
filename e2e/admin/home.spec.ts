import { ADMIN_ME, expect, fail, ok, test } from './adminApi';

// 내 정보·사이드바 건수는 adminApi 기본 흉내, 첫 화면 신고 목록은 빈 목록
test.beforeEach(({ adminApi }) => {
  adminApi.on('GET', '/api/v1/admin/reports', () =>
    ok({ items: [], totalCount: 0, statusCounts: {}, page: 1, size: 10 }),
  );
});

test('로그인하지 않으면 관리 화면 대신 로그인 화면으로 보낸다', async ({ page, adminApi }) => {
  // BFF가 쿠키 없음으로 주는 401. 백엔드 주소 설정 여부와 관계없이 같은 분기 고정
  adminApi.on('GET', ADMIN_ME, () => fail(401, 'BFF_UNAUTHENTICATED', '인증이 필요합니다.'));
  await page.goto('/reports');

  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('heading', { level: 1, name: '로그인' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: '관리 메뉴' })).toHaveCount(0);
});

test('로그인했으면 첫 화면은 신고 조회 및 처리이고 사이드바에 계정명을 그린다', async ({
  page,
}) => {
  await page.goto('/');

  await expect(page).toHaveURL(/\/reports$/);
  await expect(page.getByRole('heading', { level: 1, name: '신고 조회・처리' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: '관리 메뉴' })).toBeVisible();
  await expect(page.getByText('bunch-admin')).toBeVisible();
});

test('로그인한 상태로 로그인 화면에 오면 첫 화면으로 보낸다', async ({ page }) => {
  await page.goto('/login');

  await expect(page).toHaveURL(/\/reports$/);
});
