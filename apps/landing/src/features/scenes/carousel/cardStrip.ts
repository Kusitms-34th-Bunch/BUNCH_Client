import gsap from 'gsap';
import { CAROUSEL_PHOTOS } from './carouselPhotos';

export const CARD = { width: 285, height: 346, top: 168, radius: 26 };

/** 폰 가운데. 카드 중심이 이 x좌표에 올 때 폰 화면 사진이 됨 */
const SLOT_X = 725.5;
const PITCH = 317;
// 폰 바로 옆 카드만 309.5px로 조금 더 가까움
const NEAR_PULL = 7.5;
const LOOP = PITCH * CAROUSEL_PHOTOS.length;

const RISE = 40;
const FLOW_PER_STEP = PITCH * 2.2;
const DRIFT_PER_SECOND = 36;

/** 장면 시각(step). `scrollPace.ts`와 같은 눈금 */
export const STRIP_STEP = {
  appear: 4.2,
  appeared: 4.7,
  // 흐르기 시작하는 시각. 01의 사진이 다 사라진 뒤라야 폰 속 사진과 겹치지 않음
  flow: 4.5,
  // 되감을 때 이 시각부터 첫 사진이 폰 안으로 돌아오기 시작
  rewind: 4.9,
  slowDown: 5.6,
  unwarp: 5.7,
  snap: 5.95,
  end: 6.25,
} as const;

const easeInOut = gsap.parseEase('power2.inOut');
const easeOut = gsap.parseEase('power2.out');
const clamp = gsap.utils.clamp(0, 1);
const getProgress = (step: number, from: number, until: number) =>
  clamp((step - from) / (until - from));

/** 폰 가운데에서 잰 거리를 순환 범위(-LOOP/2 ~ LOOP/2)로 옮김 */
const wrap = gsap.utils.wrap(-LOOP / 2, LOOP / 2);

export type StripCard = {
  photoIndex: number;
  left: number;
  top: number;
  opacity: number;
  /** 폰 가운데와 카드 중심 사이 거리 */
  distance: number;
};

export type StripFrame = {
  cards: StripCard[];
  activeIndex: number;
  warp: number;
  /** 같은 값이면 같은 그림 */
  key: string;
};

/** 스크롤로 흐른 거리. 1step 뒤부터 느려짐 */
const getFlow = (step: number) => {
  const elapsed = gsap.utils.clamp(0, 1.7, step - STRIP_STEP.flow);
  return (elapsed - Math.max(0, elapsed - 1) ** 2 / 1.4) * FLOW_PER_STEP;
};

type DriftTick = { previousStep: number; step: number; seconds: number };

/** 스크롤을 멈춰도 천천히 흐른 거리를 더한 값. 멈출 칸이 바뀌지 않게 스냅 전에 멈춤 */
export function advanceDrift(drift: number, { previousStep, step, seconds }: DriftTick) {
  // 01로 되감으면 흐른 거리를 줄여, 01의 사진과 폰 속 첫 사진을 이음
  if (step < previousStep && step < STRIP_STEP.rewind) {
    const from = Math.min(previousStep, STRIP_STEP.rewind);
    return drift * getProgress(step, STRIP_STEP.flow, from);
  }
  if (step < STRIP_STEP.flow || step >= STRIP_STEP.snap) return drift;
  const slowed = easeInOut(getProgress(step, STRIP_STEP.slowDown, STRIP_STEP.snap));
  return wrap(drift + DRIFT_PER_SECOND * (1 - slowed) * seconds);
}

export function getStripFrame(step: number, drift: number): StripFrame {
  const flowed = getFlow(step) + drift;
  const stop = Math.round((getFlow(STRIP_STEP.end) + drift) / PITCH) * PITCH;
  const snap = easeInOut(getProgress(step, STRIP_STEP.snap, STRIP_STEP.end));

  return layoutCards(
    gsap.utils.interpolate(flowed, stop, snap),
    getProgress(step, STRIP_STEP.appear, STRIP_STEP.appeared),
    1 - easeInOut(getProgress(step, STRIP_STEP.unwarp, STRIP_STEP.end)),
  );
}

function layoutCards(offset: number, appear: number, warp: number): StripFrame {
  const gaps = CAROUSEL_PHOTOS.map((_, index) => wrap(index * PITCH - offset));
  // 한 바퀴(2536)보다 넓은 창에서도 끝까지 차도록 반대편에 한 벌 더 배치
  const cards = [...gaps, ...gaps.map((gap) => (gap > 0 ? gap - LOOP : gap + LOOP))].map(
    (gap, index) => placeCard(gap, index % CAROUSEL_PHOTOS.length, appear, warp),
  );
  const activeIndex = gaps.findIndex((gap) => gap > -PITCH * 0.65 && gap <= PITCH * 0.35);

  return { cards, activeIndex, warp, key: [offset, appear, warp].join() };
}

function placeCard(gap: number, photoIndex: number, appear: number, warp: number): StripCard {
  const fromSlot = gap - NEAR_PULL * Math.sign(gap) * Math.min(1, Math.abs(gap) / PITCH);
  const distance = Math.abs(fromSlot);
  // 폰에 가까운 카드부터 등장
  const shown = clamp(appear * 1.6 - Math.min(distance / 1400, 0.6));
  // 왜곡이 풀리면 폰 뒤 카드의 양옆이 드러나므로, 폰에 가까운 만큼 함께 숨김
  const behindPhone = 1 - easeInOut(getProgress(distance, 150, 290));

  return {
    photoIndex,
    left: SLOT_X + fromSlot - CARD.width / 2,
    top: CARD.top + (1 - easeOut(shown)) * RISE,
    opacity: shown * (1 - behindPhone * (1 - warp ** 3)),
    distance,
  };
}

/** 움직이지 않는 화면(시안의 배치) */
export const STILL_STRIP = layoutCards(0, 1, 0);
