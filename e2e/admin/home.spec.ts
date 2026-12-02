import { expect, test } from '@playwright/test';

test('첫 화면은 신고 조회 및 처리로 이동하고 사이드바 메뉴를 그린다', async ({ page }) => {
  await page.goto('/');

  await expect(page).toHaveURL(/\/reports$/);
  await expect(page.getByRole('heading', { level: 1, name: '신고 조회・처리' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: '관리 메뉴' })).toBeVisible();
});

test('로그인 화면에는 사이드바가 없다', async ({ page }) => {
  await page.goto('/login');

  await expect(page.getByRole('heading', { level: 1, name: '로그인' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: '관리 메뉴' })).toHaveCount(0);
});
