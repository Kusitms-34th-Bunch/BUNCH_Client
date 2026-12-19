import { describe, expect, it } from 'vitest';
import { advanceDrift, CARD, getStripFrame, STILL_STRIP, STRIP_STEP } from './cardStrip';

const SLOT_X = 725.5;
const getGap = ({ left }: { left: number }) => left + CARD.width / 2 - SLOT_X;

describe('캐러셀 카드 배치', () => {
  it('정지 화면은 시안의 카드 위치와 같고 폰 뒤 카드는 숨긴다', () => {
    const shown = STILL_STRIP.cards.filter(({ opacity }) => opacity > 0);
    const lefts = shown.map(({ left }) => left).sort((a, b) => a - b);

    expect(lefts).toEqual(expect.arrayContaining([-43.5, 273.5, 892.5, 1209.5]));
    expect(STILL_STRIP.cards[0]?.opacity).toBe(0);
  });

  it('흐르기 시작할 때 폰 화면에는 01에서 이어진 첫 사진이 있다', () => {
    expect(getStripFrame(STRIP_STEP.flow, 0).activeIndex).toBe(0);
  });

  it('폰에 가까운 카드부터 나타난다', () => {
    const { cards } = getStripFrame(4.4, 0);
    const byDistance = [...cards].sort((a, b) => a.distance - b.distance);

    byDistance.slice(1).forEach((card, index) => {
      expect(card.opacity).toBeLessThanOrEqual(byDistance[index]?.opacity ?? 0);
    });
  });

  it.each([0, 137, -820, 1200])(
    '흐른 거리(%d)와 관계없이 한 카드가 폰 가운데에 멈춘다',
    (drift) => {
      const { cards, activeIndex, warp } = getStripFrame(STRIP_STEP.end, drift);
      const center = cards[activeIndex];

      expect(warp).toBe(0);
      expect(center && getGap(center)).toBeCloseTo(0);
      expect(center?.opacity).toBe(0);
    },
  );

  it.each([0, 80, 170, 480, 1100])(
    '멈추는 동안(흐른 거리 %d) 카드의 위치와 투명도가 튀지 않는다',
    (drift) => {
      const frames = Array.from({ length: 241 }, (_, index) =>
        getStripFrame(5.65 + index * 0.0025, drift).cards.filter(({ distance }) => distance < 900),
      );

      frames.slice(1).forEach((cards, index) => {
        cards.forEach((card) => {
          const before = frames[index]?.find(({ left }) => Math.abs(left - card.left) < 30);
          // 화면 가장자리로 새로 들어온 카드는 제외
          if (card.distance > 850) return;
          expect(before).toBeDefined();
          expect(Math.abs((before?.opacity ?? 0) - card.opacity)).toBeLessThan(0.1);
        });
      });
    },
  );

  it('한 바퀴보다 넓은 창에서도 카드가 같은 간격으로 이어진다', () => {
    const gaps = STILL_STRIP.cards.map(getGap).sort((a, b) => a - b);
    const steps = gaps.slice(1).map((gap, index) => Math.round(gap - (gaps[index] ?? 0)));

    expect(gaps.at(0)).toBeLessThan(-2000);
    expect(gaps.at(-1)).toBeGreaterThan(2000);
    steps.forEach((step) => expect([309, 310, 317]).toContain(step));
  });
});

describe('저절로 흐르는 거리', () => {
  const rest = (drift: number, step: number) =>
    advanceDrift(drift, { previousStep: step, step, seconds: 1 });

  it('스크롤을 멈춰도 캐러셀이 시작한 뒤부터 스냅 전까지 흐른다', () => {
    [STRIP_STEP.flow, 4.8, 5, 5.4, 5.7].forEach((step) => {
      expect(rest(0, step)).toBeGreaterThan(5);
    });
    expect(rest(10, 4.45)).toBe(10);
    expect(rest(10, STRIP_STEP.snap)).toBe(10);
  });

  it('스냅에 가까워질수록 느려진다', () => {
    expect(rest(0, 5.85)).toBeLessThan(rest(0, 5.65));
  });

  it('01로 되감으면 첫 사진이 폰 안으로 돌아온다', () => {
    let drift = 900;
    for (let step = 5; step > STRIP_STEP.flow; step -= 0.05)
      drift = advanceDrift(drift, { previousStep: step, step: step - 0.05, seconds: 0.016 });

    expect(getStripFrame(STRIP_STEP.flow, drift).activeIndex).toBe(0);
    expect(drift).toBeCloseTo(0);
  });
});
