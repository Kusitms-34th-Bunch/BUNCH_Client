import { describe, expect, it } from 'vitest';
import { getScrollScreens, getScrollSegments } from './scrollPace';

describe('스크롤 길이', () => {
  it('구간이 처음부터 끝까지 끊기지 않고 이어진다', () => {
    const segments = getScrollSegments('desktop');

    expect(segments[0]?.from).toBe(0);
    segments.slice(1).forEach((segment, index) => {
      expect(segment.from).toBe(segments[index]?.until);
    });
  });

  it('전체 길이는 구간 길이의 합이고 모바일이 더 짧다', () => {
    const total = getScrollSegments('desktop').reduce((sum, { screens }) => sum + screens, 0);

    expect(getScrollScreens('desktop')).toBeCloseTo(total);
    expect(getScrollScreens('mobile')).toBeLessThan(total);
  });
});
