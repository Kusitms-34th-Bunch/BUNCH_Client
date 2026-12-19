import gsap from 'gsap';
import type { StageLayout } from '../lib/stage';
import { getGridCells, getGridLines, GRID } from './gridLayout';

const EASE_IN_OUT = gsap.parseEase('power2.inOut');

/** 어두워지는 진행의 마지막 20%에서만 투명해지는 곡선 */
const fadeAtEnd = (progress: number) => {
  const dimmed = EASE_IN_OUT(progress);
  return EASE_IN_OUT(Math.max(0, (dimmed - 0.8) / 0.2));
};

const CELL_SECONDS = 0.3;

/** 칸이 하나씩 채워지는 움직임. 칸마다 트윈을 두면 스타일 계산이 칸 수만큼 반복돼 끊기므로 한 번에 씀 */
function createCellReveal(root: HTMLElement, layout: StageLayout) {
  const elements = root.querySelectorAll<HTMLElement>('[data-intro="cell"]');
  const cells = getGridCells(layout);
  const starts = cells.map(({ startAt }) => startAt);
  const roundness = (GRID[layout].cellRadius / (cells[0]?.width ?? 1)) * 100;
  const shown: number[] = [];
  const from = Math.min(...starts);
  let current = from;

  return {
    from,
    until: Math.max(...starts) + CELL_SECONDS,
    time(next?: number) {
      if (next === undefined) return current;
      current = next;
      elements.forEach(({ style }, index) => {
        const startAt = starts[index] ?? 0;
        const eased = EASE_IN_OUT(gsap.utils.clamp(0, 1, (next - startAt) / CELL_SECONDS));
        const progress = Math.round(eased * 1000) / 1000;
        if (shown[index] === progress) return;
        shown[index] = progress;
        style.opacity = String(progress);
        style.transform = `scale(${0.92 + 0.08 * progress})`;
        style.borderRadius = `${roundness * progress}%`;
      });
      return current;
    },
  };
}

/** 01 인트로. 시각은 `scrollPace.ts`의 step 눈금 */
export function createIntroTimeline(root: HTMLElement, layout: StageLayout) {
  const find = (name: string) => root.querySelectorAll(`[data-intro="${name}"]`);
  const { photo } = GRID[layout];
  const startScale = photo.start.size / photo.end.size;
  const getOffset = (axis: 'x' | 'y') => {
    const startCenter = photo.start[axis] + photo.start.size / 2;
    const endCenter = photo.end[axis] + photo.end.size / 2;
    return ((startCenter - endCenter) / photo.end.size) * 100;
  };

  const timeline = gsap.timeline({ defaults: { ease: 'power2.inOut' } });

  timeline
    .fromTo(
      find('logo'),
      { filter: 'brightness(1)' },
      { filter: 'brightness(0.03)', duration: 0.8 },
      0.35,
    )
    .fromTo(find('logo'), { opacity: 1 }, { opacity: 0, duration: 0.8, ease: fadeAtEnd }, 0.35);

  const lines = find('line');
  getGridLines(layout).forEach(({ axis, startAt }, index) => {
    const scale = axis === 'column' ? 'scaleY' : 'scaleX';
    timeline.fromTo(lines[index] ?? null, { [scale]: 0 }, { [scale]: 1, duration: 0.7 }, startAt);
  });

  timeline
    .fromTo(find('lines'), { opacity: 1 }, { opacity: 0, duration: 0.6 }, 2)
    .fromTo(find('gaps'), { opacity: 0 }, { opacity: 1, duration: 0.6 }, 2);

  const cells = createCellReveal(root, layout);
  timeline.fromTo(
    cells,
    { time: cells.from },
    { time: cells.until, duration: cells.until - cells.from, ease: 'none' },
    cells.from,
  );

  return timeline
    .fromTo(find('photo'), { opacity: 0 }, { opacity: 1, duration: 0.3, ease: 'none' }, 2.5)
    .fromTo(find('hint'), { opacity: 1 }, { opacity: 0, duration: 0.4 }, 2.9)
    .fromTo(
      find('photo'),
      {
        scale: startScale,
        xPercent: getOffset('x'),
        yPercent: getOffset('y'),
        '--photo-scale': startScale,
        '--lift': 0,
      },
      { scale: 1, xPercent: 0, yPercent: 0, '--photo-scale': 1, '--lift': 1, duration: 0.5 },
      3,
    );
}
