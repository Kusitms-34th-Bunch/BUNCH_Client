import type { StageLayout } from './stage';

/**
 * 스크롤 길이를 정하는 곳. 장면 시각(step)은 프로토타입과 같은 눈금이고,
 * 각 구간을 지나는 데 필요한 스크롤은 `(until - 이전 until) × pace × SCREENS_PER_STEP`개 화면
 */
const PACE = [
  { until: 1.15, pace: 1.35 }, // 로고가 사라지고 선이 그려지는 구간
  { until: 2, pace: 0.45 }, // 선이 다 그려진 뒤 머무는 구간
  { until: 3, pace: 2.2 }, // 칸이 채워지고 사진이 나타나는 구간
  { until: 3.5, pace: 1 }, // 사진이 커지는 구간
  { until: 6.25, pace: 1 }, // 사진이 폰으로 들어가고 카드가 흐르다 멈추는 구간
] as const;

// 전체 스크롤 길이의 배율. 모든 장면을 만든 뒤 직접 굴려 보며 조정할 값
const SCREENS_PER_STEP: Record<StageLayout, number> = { desktop: 2.3, mobile: 1.85 };

export type ScrollSegment = { from: number; until: number; screens: number };

export function getScrollSegments(layout: StageLayout): ScrollSegment[] {
  return PACE.map(({ until, pace }, index) => {
    const from = PACE[index - 1]?.until ?? 0;
    return { from, until, screens: (until - from) * pace * SCREENS_PER_STEP[layout] };
  });
}

/** 장면 전체를 지나는 데 필요한 스크롤(화면 높이의 배수) */
export const getScrollScreens = (layout: StageLayout) =>
  getScrollSegments(layout).reduce((total, { screens }) => total + screens, 0);
