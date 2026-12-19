import { describe, expect, it } from 'vitest';
import { getScrollSegments } from '../lib/scrollPace';
import { createCarouselTimeline } from './carouselTimeline';

const LAYOUTS = ['desktop', 'mobile'] as const;

const renderLayers = () => {
  const root = document.createElement('div');
  root.innerHTML =
    '<div data-intro="grid"></div><div data-intro="photo" style="opacity: 1"></div><div data-carousel="phone"></div>';
  const find = (selector: string) => root.querySelector<HTMLElement>(selector)?.style;
  return {
    root,
    grid: find('[data-intro="grid"]'),
    photo: find('[data-intro="photo"]'),
    phone: find('[data-carousel="phone"]'),
  };
};

describe.each(LAYOUTS)('캐러셀로 넘어가는 타임라인(%s)', (layout) => {
  it('01 장면이 끝날 때까지 폰은 보이지 않는다', () => {
    const { root, phone } = renderLayers();
    createCarouselTimeline(root, layout).pause().time(3.5);

    expect(phone?.visibility).toBe('hidden');
  });

  it('스크롤이 끝나면 폰만 남고 그리드와 날아온 사진은 사라진다', () => {
    const { root, grid, photo, phone } = renderLayers();
    const timeline = createCarouselTimeline(root, layout).pause();
    timeline.time(timeline.duration());

    expect(timeline.duration()).toBeCloseTo(getScrollSegments(layout).at(-1)?.until ?? 0);
    expect(phone?.visibility).toBe('inherit');
    expect(grid?.visibility).toBe('hidden');
    expect(photo?.visibility).toBe('hidden');
  });
});
