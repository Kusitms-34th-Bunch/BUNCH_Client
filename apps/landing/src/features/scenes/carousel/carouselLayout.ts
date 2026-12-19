import type { StageLayout } from '../lib/stage';

/** 02 시안(1440×900)을 배치마다 놓는 위치와 배율. 모바일은 데스크톱 시안을 62%로 줄인 화면 */
export const CAROUSEL_FRAME: Record<StageLayout, { left: number; top: number; scale: number }> = {
  desktop: { left: 0, top: 0, scale: 1 },
  mobile: { left: -261.69, top: 96, scale: 0.62 },
};

const STAGE_CENTER: Record<StageLayout, number> = { desktop: 720, mobile: 187.5 };

/** 폰 화면 속 첫 피드 카드 */
export const FEED_CARD = { left: 632.6, top: 207.9, width: 185, height: 232, radius: 12.94 };

/** 카드를 그리는 캔버스가 덮는 세로 범위. 등장할 때 40px 아래에서 올라오는 카드까지 포함 */
export const CANVAS_AREA = { top: 160, height: 402 };

/** 화면 가로 한가운데에 오는 02 시안의 x좌표 */
export const getFrameCenter = (layout: StageLayout) =>
  (STAGE_CENTER[layout] - CAROUSEL_FRAME[layout].left) / CAROUSEL_FRAME[layout].scale;

/** 폰 속 피드 카드가 장면 틀에서 차지하는 자리 */
export function getFeedCardRect(layout: StageLayout) {
  const { left, top, scale } = CAROUSEL_FRAME[layout];
  return {
    x: left + FEED_CARD.left * scale,
    y: top + FEED_CARD.top * scale,
    width: FEED_CARD.width * scale,
    height: FEED_CARD.height * scale,
    radius: FEED_CARD.radius * scale,
  };
}
