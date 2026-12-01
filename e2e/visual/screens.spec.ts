import { expect, test, type Page } from '@playwright/test';
import { freezeClock, waitForStillScreen } from './stabilize';

// 가짜 서버의 시작 세션(apps/web/src/mocks/db/seed.ts). 첫 문서보다 먼저 넣어야 시작 데이터에 반영됨
const startAnonymous = (page: Page, { introSeen }: { introSeen: boolean }) =>
  page.addInitScript((seen) => {
    localStorage.setItem('bunch:mock-session', 'anonymous');
    if (seen) localStorage.setItem('bunch:intro-seen', '1');
  }, introSeen);

const snap = async (page: Page, name: string) => {
  await waitForStillScreen(page);
  // 재생 중인 영상은 프레임마다 달라 가림
  await expect(page).toHaveScreenshot(`${name}.png`, { mask: [page.locator('video')] });
};

test.beforeEach(({ page }) => freezeClock(page));

test.describe('로그인한 멤버', () => {
  test('피드', async ({ page }) => {
    await page.goto('/feed');
    await expect(page.getByRole('heading', { level: 2 }).first()).toBeVisible();
    await snap(page, 'feed');
  });

  test('사진함', async ({ page }) => {
    await page.goto('/photos');
    await expect(page.getByRole('region', { name: '10월 18일 일요일' })).toBeVisible();
    await snap(page, 'photo-box');
  });

  // 목록에서 연 상세는 겹쳐 뜨는 화면이라 그 위의 시트가 가려지지 않는지(#653)
  test('사진함에서 연 사진 상세와 날짜 바꾸기 시트', async ({ page }) => {
    await page.goto('/photos');
    await page.locator('a[href="/photos/4"]').click();
    await expect(page).toHaveURL(/\/photos\/4$/);
    await page.getByRole('button', { name: '더보기' }).click();
    await page.getByRole('menuitem', { name: '날짜 바꾸기' }).click();
    await expect(page.getByRole('dialog', { name: '날짜 바꾸기' })).toBeVisible();
    await snap(page, 'photo-detail-date-sheet');
  });

  test('번치 홈', async ({ page }) => {
    await page.goto('/bunch');
    await expect(page.getByRole('heading', { name: '여행쥬아' })).toBeVisible();
    // 프로필은 먼저 그려지고 번들 목록은 따로 받아 그 사이 스켈레톤이 보임(받는 동안만 상태 문구가 있음)
    await expect(page.getByText('번들을 불러오는 중이에요')).toHaveCount(0);
    await snap(page, 'bunch-home');
  });
});

test.describe('처음 연 사람', () => {
  test('인트로 첫 장면과 가이드 첫 장', async ({ page }) => {
    await startAnonymous(page, { introSeen: false });
    await page.goto('/intro');
    const next = page.getByRole('button', { name: '다음 장면' });
    await expect(next).not.toHaveAttribute('aria-disabled');
    await snap(page, 'intro');

    // 동작 줄이기에서는 장면이 저절로 넘어가지 않아 가이드가 나올 때까지 누름
    // 마지막 장면을 누르면 버튼이 잠깐 aria-disabled가 된 뒤 사라져 짧게 누르고 넘어감
    const guideTitle = page.getByRole('heading', { name: /각자 찍은 사진을/ });
    for (let scene = 0; scene < 8 && !(await guideTitle.isVisible()); scene += 1) {
      await next.click({ timeout: 2_000 }).catch(() => undefined);
    }
    await expect(guideTitle).toBeVisible();
    await snap(page, 'intro-guide');
  });

  test('로그인', async ({ page }) => {
    await startAnonymous(page, { introSeen: true });
    await page.goto('/login');
    await expect(page.getByRole('button', { name: /카카오/ })).toBeVisible();
    await snap(page, 'login');
  });
});
