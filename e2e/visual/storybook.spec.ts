import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { freezeClock, waitForStillScreen } from './stabilize';

type IndexEntry = { id: string; title: string; type: string; importPath: string; tags?: string[] };

// 테스트를 모으기 전에 정적 빌드가 있어야 함(yarn e2e:visual이 먼저 build-storybook)
const index = JSON.parse(
  readFileSync(join(__dirname, '../../packages/design-system/storybook-static/index.json'), 'utf8'),
) as { entries: Record<string, IndexEntry> };

// 어드민 컴포넌트는 web 화면이 아니라 제외. 시간·무작위에 따라 그림이 바뀌는 스토리는 tags에 'skip-visual'
const byTitle = new Map<string, string[]>();
for (const entry of Object.values(index.entries)) {
  if (entry.type !== 'story' || entry.importPath.includes('/components/admin/')) continue;
  if (entry.tags?.includes('skip-visual')) continue;
  byTitle.set(entry.title, [...(byTitle.get(entry.title) ?? []), entry.id]);
}

// 오늘 기준으로 그리는 스토리(날짜 바꾸기 시트의 보이는 달·선택 가능 날짜)가 날마다 달라지지 않게
test.beforeEach(({ page }) => freezeClock(page));

// 컴포넌트 하나를 테스트 하나로(워커끼리 나눠 돌고, 한 스토리가 달라도 나머지를 계속 비교)
for (const [title, ids] of byTitle) {
  test(title, async ({ page }) => {
    for (const id of ids) {
      await test.step(id, async () => {
        await page.goto(`/iframe.html?id=${id}&viewMode=story`);
        // 글자 없는 컴포넌트(체크 상자 등)도 있어 그려진 요소로 판단. 대화상자는 root 밖 포털에 그려짐
        const rendered = page.locator('#storybook-root > *, [role="dialog"], [role="alertdialog"]');
        await expect(rendered.first()).toBeAttached();
        await waitForStillScreen(page);
        await expect.soft(page).toHaveScreenshot(`${id}.png`);
      });
    }
  });
}
