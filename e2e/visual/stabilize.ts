/// <reference lib="dom" />
import type { Page } from '@playwright/test';

// 경과 시간 글자(「2일 전」)·오늘 달력이 날마다 바뀌지 않게 고정한 현재 시각
const FIXED_NOW = new Date('2026-12-01T12:00:00+09:00');

/** 첫 문서보다 먼저 시각을 고정(가짜 서버의 시작 데이터도 이 시각 기준으로 만들어짐) */
export const freezeClock = (page: Page) => page.clock.setFixedTime(FIXED_NOW);

/**
 * 화면 안에 보이는 사진을 다 받고 글꼴이 준비될 때까지 기다림
 * 화면 밖의 지연 로딩 사진은 받지 않으므로 제외(기다리면 끝나지 않음)
 */
export const waitForStillScreen = async (page: Page) => {
  await page.waitForFunction(() =>
    [...document.images]
      .filter((image) => {
        const { top, bottom, width, height } = image.getBoundingClientRect();
        return width > 0 && height > 0 && bottom > 0 && top < innerHeight;
      })
      // 불러오지 못한 사진은 컴포넌트가 data-failed로 표시해 숨김(실패 상태 스토리, #666)
      .every(
        (image) => image.complete && (image.naturalWidth > 0 || image.dataset.failed !== undefined),
      ),
  );
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
};
