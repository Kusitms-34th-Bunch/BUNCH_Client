import type { StageLayout } from '../lib/stage';

type Rect = { x: number; y: number; size: number };
type GridConfig = {
  center: { x: number; y: number };
  columns: { origin: number; gap: number; from: number; to: number };
  rows: { origin: number; gap: number; from: number; to: number };
  /** 이 거리에서 가장 늦게 시작. `isClamped`면 더 멀어도 같은 시각 */
  reach: { x: number; y: number; cell: number };
  isClamped: boolean;
  cellRadius: number;
  photo: { start: Rect; end: Rect };
};

export const GRID: Record<StageLayout, GridConfig> = {
  desktop: {
    center: { x: 720, y: 450 },
    columns: { origin: 104.5, gap: 249.6, from: -4, to: 9 },
    rows: { origin: 200.5, gap: 250, from: -2, to: 4 },
    reach: { x: 720, y: 450, cell: 900 },
    isClamped: false,
    cellRadius: 30,
    photo: { start: { x: 355, y: 202, size: 247 }, end: { x: 290, y: 138, size: 376 } },
  },
  mobile: {
    center: { x: 187.5, y: 406 },
    columns: { origin: 0, gap: 125, from: -7, to: 10 },
    rows: { origin: 93.5, gap: 125, from: -3, to: 8 },
    reach: { x: 250, y: 500, cell: 500 },
    isClamped: true,
    cellRadius: 14,
    photo: { start: { x: 126.5, y: 345, size: 122 }, end: { x: 87.5, y: 306, size: 200 } },
  },
};

const CELL_INSET = 1.5;
const COLUMN_START = { base: 0.02, spread: 0.35 };
const ROW_START = { base: 0.15, spread: 0.3 };
const CELL_START = { base: 2, spread: 0.3 };

const getPositions = ({ origin, gap, from, to }: GridConfig['columns']) =>
  Array.from({ length: to - from + 1 }, (_, index) => origin + gap * (from + index));

const getGaps = (positions: number[]) =>
  positions.slice(1).map((end, index) => {
    const start = (positions[index] ?? end) + CELL_INSET;
    return { start, size: end - CELL_INSET - start };
  });

/** 화면 가운데에 가까울수록 먼저 시작하는 시각 */
const getStart = (
  { base, spread }: typeof COLUMN_START,
  distance: number,
  reach: number,
  maxRatio: number,
) => base + Math.min(distance / reach, maxRatio) * spread;

export function getGridLines(layout: StageLayout) {
  const { center, columns, rows, reach, isClamped } = GRID[layout];
  const maxRatio = isClamped ? 1 : Infinity;

  return [
    ...getPositions(columns).map((position) => ({
      axis: 'column' as const,
      position,
      startAt: getStart(COLUMN_START, Math.abs(position - center.x), reach.x, maxRatio),
    })),
    ...getPositions(rows).map((position) => ({
      axis: 'row' as const,
      position,
      startAt: getStart(ROW_START, Math.abs(position - center.y), reach.y, maxRatio),
    })),
  ];
}

export function getGridCells(layout: StageLayout) {
  const { center, columns, rows, reach, isClamped } = GRID[layout];
  const columnGaps = getGaps(getPositions(columns));

  return getGaps(getPositions(rows)).flatMap((row) =>
    columnGaps.map((column) => ({
      left: column.start,
      top: row.start,
      width: column.size,
      height: row.size,
      startAt: getStart(
        CELL_START,
        Math.hypot(column.start + column.size / 2 - center.x, row.start + row.size / 2 - center.y),
        reach.cell,
        isClamped ? 1.2 : Infinity,
      ),
    })),
  );
}
