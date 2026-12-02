import { describe, expect, it } from 'vitest';
import { filterAndSortSuspensions } from './suspensionList';

const row = (id: string, startAt: string, endAt: string | null, releasedAt: string | null) => ({
  id,
  suspension: { startAt, endAt, days: endAt === null ? null : 30, reason: 'spam' as const },
  releasedAt,
});

const rows = [
  row('a', '2026-11-01T00:00:00Z', '2026-11-30T00:00:00Z', null),
  row('b', '2026-11-03T00:00:00Z', null, null),
  row('c', '2026-10-01T00:00:00Z', '2026-10-30T00:00:00Z', '2026-10-15T00:00:00Z'),
  row('d', '2026-11-02T00:00:00Z', '2026-11-08T00:00:00Z', null),
  row('e', '2026-09-01T00:00:00Z', '2026-09-30T00:00:00Z', '2026-10-20T00:00:00Z'),
];
const ids = (list: { id: string }[]) => list.map((item) => item.id);

describe('filterAndSortSuspensions', () => {
  it('전체·정지 중의 최신순은 정지 일시가 최근인 순이다', () => {
    expect(ids(filterAndSortSuspensions([...rows], 'all', 'latest'))).toEqual([
      'b',
      'd',
      'a',
      'c',
      'e',
    ]);
    expect(ids(filterAndSortSuspensions([...rows], 'suspended', 'latest'))).toEqual([
      'b',
      'd',
      'a',
    ]);
  });

  it('해제됨의 최신순은 해제일이 최근인 순이다', () => {
    expect(ids(filterAndSortSuspensions([...rows], 'released', 'latest'))).toEqual(['e', 'c']);
  });

  it('해제 임박순은 정지 중에서 종료일이 빠른 순이고 영구는 맨 뒤다', () => {
    expect(ids(filterAndSortSuspensions([...rows], 'suspended', 'releaseSoon'))).toEqual([
      'd',
      'a',
      'b',
    ]);
  });

  it('해제 임박순을 정지 중이 아닌 상태에 주면 최신순으로 본다', () => {
    expect(ids(filterAndSortSuspensions([...rows], 'all', 'releaseSoon'))).toEqual(
      ids(filterAndSortSuspensions([...rows], 'all', 'latest')),
    );
  });
});
