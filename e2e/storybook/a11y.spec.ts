import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

type IndexEntry = { id: string; title: string; type: string };

// design-system 스토리 하나하나를 axe로 검사(WCAG 2.2 A·AA). 정적 빌드가 먼저 있어야 함(pnpm e2e:storybook-a11y)
// 화면 단위 규칙(랜드마크·h1 등 best-practice)은 컴포넌트만 그린 스토리에 맞지 않아 뺌. 화면 검사는 e2e/web/a11y.spec.ts
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
// label-content-name-mismatch(실험 규칙)가 보이는 글자를 이름이 담아도 잡는 컴포넌트(2026-12-02 확인한 오탐)
// 날짜 칸 「1」 → 「2026년 10월 1일」(한국어 날짜 단위), 제목+설명 버튼(설명은 aria-describedby라 이름에 없음), 답글 수 「1」 → 「…답글 1개」
const KNOWN_LABEL_MISMATCH = new Set([
  'Components/Calendar',
  'Web/Overlay/BottomSheet/DateChangeSheet',
  'Web/Feedback/Accordion',
  'Web/Card/UploadOptionCard',
  'Web/Overlay/BottomSheet/PhotoImportSheet',
  'Web/Overlay/BottomSheet/PhotoUploadSheet',
  'Web/Feed/CommentItem',
]);

// 알려진 대비 부족(글자색/배경색, 디자이너 확인 대기 #226·#560): Figma 색 그대로라 토큰을 바꿀 때 함께 고침
// 컴포넌트(스토리 묶음)별로 고정해 같은 색을 새 컴포넌트가 쓰면 실패하고, 목록의 조합이 더 나오지 않으면(고쳐짐) 실패함(2026-12-02 첫 실행 기준)
const KNOWN_LOW_CONTRAST: Record<string, string[]> = {
  'Admin/Input/PlaceSearch': ['#969aa0/#f5f5f5', '#969aa0/#ffffff'],
  'Admin/Input/SearchBar': ['#f04d29/#f5f5f5'],
  'Admin/ListItem/Table': ['#ff9100/#fff6e6'],
  'Admin/Navigation/AdminHeader': ['#969aa0/#ffffff'],
  'Admin/Navigation/SideMenu': ['#ff53c5/#fff0fa'],
  'Admin/Overlay/Drawer': ['#969aa0/#ffffff'],
  'Admin/Selection/Dropdown': ['#bcbec2/#ffffff'],
  'Components/AdPhotoCard': ['#bcbec2/#f5f5f5'],
  'Components/Badge': ['#777ff2/#f1f2ff', '#ffffff/#777ff2'],
  'Components/Button': ['#ffffff/#db3c19'],
  'Components/ColorBadge': [
    '#00dd4b/#e6fcee',
    '#e6fcee/#00dd4b',
    '#ff53c5/#fff0fa',
    '#ff9100/#fff6e6',
    '#fff0fa/#ff53c5',
    '#fff6e6/#ff9100',
  ],
  'Components/LabeledTextArea': ['#f04d29/#ffffff'],
  'Components/LabeledTextField': [
    '#969aa0/#ffffff',
    '#babdc0/#ffffff',
    '#bcbec2/#ffffff',
    '#f04d29/#ffffff',
    '#f9b8a9/#ffffff',
  ],
  'Components/Option': ['#bcbec2/#ffffff'],
  'Components/TextButton': ['#f04d29/#ffffff'],
  'Components/TextField': ['#b5b8f2/#f9faff', '#bcbec2/#ffffff'],
  'Components/Toast': ['#ffffff/#7c7e81'],
  'Web/Card/AddMemberCard': ['#bcbec2/#ffffff'],
  'Web/Card/BundleCommentCard': ['#bcbec2/#ffffff', '#f04d29/#ffffff'],
  'Web/Card/LocationCard': ['#969aa0/#ffffff'],
  'Web/Card/MemberCard': ['#bcbec2/#ffffff'],
  'Web/Card/NotificationCard': ['#bcbec2/#ffffff', '#f04d29/#ffffff'],
  'Web/Feed/BundlePhoto': ['#ffffff/#acacac'],
  'Web/Feed/CommentItem': [
    '#00dd4b/#e6fcee',
    '#969aa0/#ffffff',
    '#ff53c5/#fff0fa',
    '#ff9100/#fff6e6',
  ],
  'Web/Feed/PlacePickItem': ['#969aa0/#ffffff'],
  'Web/Feedback/ErrorBanner': ['#fff2ee/#f04d29'],
  'Web/Input/BundleTextInput': ['#f04d29/#ffffff'],
  'Web/Input/Label': ['#d3d4d7/#fbfbfb'],
  'Web/Input/TermsLabel': ['#969aa0/#ffffff'],
  'Web/ListItem/BunchListItem': ['#babdc0/#fbfbfb', '#d5d7d9/#ffffff', '#ff53c5/#fff0fa'],
  'Web/ListItem/FollowListItem': ['#969aa0/#ffffff'],
  'Web/ListItem/LocationListItem': ['#969aa0/#ffffff'],
  'Web/ListItem/MenuLabel': ['#f04d29/#ffffff'],
  'Web/ListItem/ProfileListItem': ['#a0a0a0/#ffffff'],
  'Web/Navigation/BottomNavigation': ['#ffffff/#3182f6'],
  'Web/Overlay/BottomSheet/BunchSwitchSheet': [
    '#babdc0/#fbfbfb',
    '#d5d7d9/#ffffff',
    '#ff53c5/#fff0fa',
  ],
  'Web/Overlay/BottomSheet/BundleRecommendSheet': ['#969aa0/#f5f5f5'],
  'Web/Overlay/BottomSheet/Frame': ['#969aa0/#ffffff'],
  'Web/Overlay/BottomSheet/PlacePickSheet': ['#969aa0/#ffffff'],
  'Web/Overlay/BottomSheet/PlaceSearchSheet': ['#969aa0/#ffffff'],
  'Web/Overlay/BottomSheet/ReportSheet': ['#969aa0/#ffffff'],
  'Web/Overlay/Menu': ['#f04d29/#ffffff'],
  'Web/Overlay/MenuItem': ['#f04d29/#ffffff'],
  'Web/Selection/BunchRadioItem': ['#ff53c5/#fff0fa'],
  'Web/Selection/SelectionFieldGroup': ['#969aa0/#f5f5f5'],
};

type ContrastData = { fgColor?: string; bgColor?: string };

const indexPath = join(__dirname, '../../packages/design-system/storybook-static/index.json');
const index = JSON.parse(readFileSync(indexPath, 'utf8')) as {
  entries: Record<string, IndexEntry>;
};

const byTitle = new Map<string, string[]>();
for (const entry of Object.values(index.entries)) {
  if (entry.type !== 'story') continue;
  byTitle.set(entry.title, [...(byTitle.get(entry.title) ?? []), entry.id]);
}

// 예외 목록이 지워지거나 이름이 바뀐 스토리를 가리키면 실패(예외가 쌓이지 않게)
test('예외 목록의 컴포넌트가 스토리에 있다', () => {
  const missing = [...Object.keys(KNOWN_LOW_CONTRAST), ...KNOWN_LABEL_MISMATCH].filter(
    (title) => !byTitle.has(title),
  );
  expect(missing).toEqual([]);
});

// 모션 없이 검사(전환 중 투명도·위치가 대비 판정을 흔들지 않게)
test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: 'reduce' }));

for (const [title, ids] of byTitle) {
  test(title, async ({ page }) => {
    const knownContrast = new Set(KNOWN_LOW_CONTRAST[title] ?? []);
    const seenContrast = new Set<string>();
    for (const id of ids) {
      await test.step(id, async () => {
        await page.goto(`/iframe.html?id=${id}&viewMode=story`);
        const rendered = page.locator('#storybook-root > *, [role="dialog"], [role="alertdialog"]');
        await expect(rendered.first()).toBeAttached();
        await waitForSettled(page);
        const { violations, incomplete } = await new AxeBuilder({ page })
          .withTags(TAGS)
          .exclude('[data-base-ui-focus-guard]')
          .analyze();

        // 배경을 확정하지 못하면 axe가 같은 노드를 incomplete로 옮김. 그 조합도 「본 것」으로 쳐 고쳐짐으로 오판하지 않게
        for (const { id: rule, nodes } of incomplete) {
          if (rule !== 'color-contrast') continue;
          for (const node of nodes) {
            const data = node.any.find((check) => check.id === 'color-contrast')?.data as
              | ContrastData
              | undefined;
            seenContrast.add(`${data?.fgColor}/${data?.bgColor}`);
          }
        }
        const found: { rule: string; html: string }[] = [];
        for (const { id: rule, nodes } of violations) {
          for (const node of nodes) {
            if (rule === 'color-contrast') {
              const data = node.any.find((check) => check.id === 'color-contrast')?.data as
                | ContrastData
                | undefined;
              const pair = `${data?.fgColor}/${data?.bgColor}`;
              if (knownContrast.has(pair)) {
                seenContrast.add(pair);
                continue;
              }
            }
            if (rule === 'label-content-name-mismatch' && KNOWN_LABEL_MISMATCH.has(title)) continue;
            // 보이는 아이콘보다 넓은 터치 영역을 ::before로 둔 버튼은 axe가 아이콘 크기로 판정해 실제 영역을 다시 잼
            if (rule === 'target-size' && (await touchSize(page, node.target)) >= 24) continue;
            found.push({ rule, html: node.html.slice(0, 200) });
          }
        }
        expect.soft(found, id).toEqual([]);
      });
    }
    expect(
      [...knownContrast].filter((pair) => !seenContrast.has(pair)),
      '고쳐진 대비 예외는 목록에서 지움',
    ).toEqual([]);
  });
}

// 요소의 상자에 ::before가 밖으로 넓힌 만큼을 더한 짧은 변(px)
const touchSize = (page: Page, target: unknown) =>
  page.locator((target as string[]).join(' ')).evaluate((element) => {
    const before = getComputedStyle(element, '::before');
    const rect = element.getBoundingClientRect();
    const outset = (value: string) => Math.max(0, -Number.parseFloat(value || '0'));
    return Math.min(
      rect.width + outset(before.left) + outset(before.right),
      rect.height + outset(before.top) + outset(before.bottom),
    );
  });

// 나타나는 전환(투명도는 동작 줄이기에도 남음)이 끝난 뒤 검사. 중간 색으로 대비를 재지 않게. 반복 애니메이션(스켈레톤 등)은 기다리지 않음
// 글꼴 준비와 한 프레임을 먼저 기다려 막 시작하는 전환도 잡음
const waitForSettled = (page: Page) =>
  page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise(requestAnimationFrame);
    await Promise.all(
      document
        .getAnimations()
        .filter((animation) => animation.effect?.getTiming().iterations !== Infinity)
        .map((animation) => animation.finished.catch(() => undefined)),
    );
  });
