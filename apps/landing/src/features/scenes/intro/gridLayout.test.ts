import { describe, expect, it } from 'vitest';
import { getGridCells, GRID } from './gridLayout';

describe.each(['desktop', 'mobile'] as const)('인트로 그리드(%s)', (layout) => {
  it('가운데에 가까운 칸부터 채워진다', () => {
    const { center } = GRID[layout];
    const starts = getGridCells(layout)
      .map((cell) => ({
        startAt: cell.startAt,
        distance: Math.hypot(
          cell.left + cell.width / 2 - center.x,
          cell.top + cell.height / 2 - center.y,
        ),
      }))
      .sort((a, b) => a.distance - b.distance)
      .map(({ startAt }) => startAt);

    expect(starts).toEqual([...starts].sort((a, b) => a - b));
    expect(starts.at(-1)).toBeGreaterThan(starts[0] ?? 0);
  });
});
