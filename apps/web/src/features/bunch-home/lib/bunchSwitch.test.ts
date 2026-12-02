import { describe, expect, it } from 'vitest';
import { recentBunchIdOf } from './bunchSwitch';

describe('recentBunchIdOf', () => {
  it('지금 번치를 빼고 들어갈 수 있는 첫 번치를 고른다(서버가 최근 순으로 줌)', () => {
    const bunches = [
      { id: '1', access: 'active' as const },
      { id: '2', access: 'removed' as const },
      { id: '3', access: 'active' as const },
    ];
    expect(recentBunchIdOf(bunches, '1')).toBe('3');
  });

  it('갈 번치가 없으면 없다', () => {
    expect(recentBunchIdOf([{ id: '1', access: 'active' as const }], '1')).toBeUndefined();
  });
});
