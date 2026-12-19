import { describe, expect, it } from 'vitest';
import { getScrollSegments } from '../lib/scrollPace';
import { getGridCells, getGridLines } from './gridLayout';
import { createIntroTimeline } from './introTimeline';

const LAYOUTS = ['desktop', 'mobile'] as const;

const renderLayers = (layout: (typeof LAYOUTS)[number]) => {
  const root = document.createElement('div');
  const add = (name: string, count = 1) =>
    Array.from({ length: count }, () => {
      const element = document.createElement('div');
      element.dataset.intro = name;
      root.append(element);
      return element;
    });

  return {
    root,
    logo: add('logo'),
    gaps: add('gaps'),
    cells: add('cell', getGridCells(layout).length),
    lines: add('lines'),
    line: add('line', getGridLines(layout).length),
    photo: add('photo'),
    hint: add('hint'),
  };
};

const getOpacities = (elements: HTMLElement[]) => [
  ...new Set(elements.map(({ style }) => style.opacity)),
];

describe.each(LAYOUTS)('인트로 타임라인(%s)', (layout) => {
  it('끝까지 갔다가 되돌아오면 로고와 scroll 힌트만 보인다', () => {
    const layers = renderLayers(layout);
    const timeline = createIntroTimeline(layers.root, layout);
    timeline.time(timeline.duration()).time(0);

    expect(getOpacities(layers.logo)).toEqual(['1']);
    expect(getOpacities(layers.hint)).toEqual(['1']);
    expect(getOpacities(layers.cells)).toEqual(['0']);
    expect(getOpacities(layers.photo)).toEqual(['0']);
  });

  it('스크롤이 끝나면 칸이 모두 채워지고 사진만 앞에 남는다', () => {
    const layers = renderLayers(layout);
    const timeline = createIntroTimeline(layers.root, layout);
    const end = getScrollSegments(layout).at(-1)?.until ?? 0;
    timeline.time(end);

    expect(timeline.duration()).toBeCloseTo(end);
    expect(getOpacities(layers.logo)).toEqual(['0']);
    expect(getOpacities(layers.lines)).toEqual(['0']);
    expect(getOpacities(layers.hint)).toEqual(['0']);
    expect(getOpacities(layers.cells)).toEqual(['1']);
    expect(getOpacities(layers.photo)).toEqual(['1']);
  });
});
