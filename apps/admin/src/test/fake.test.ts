import { describe, expect, it } from 'vitest';
import { formatFullDate } from '@/lib/format';
import { suspensionEndDate } from './fake';

describe('suspensionEndDate', () => {
  it('시작일을 1일째로 셀 때 N일째 23:59다', () => {
    const end = suspensionEndDate(new Date(2026, 10, 1, 10, 0), 30);
    expect(formatFullDate(end)).toBe('2026.11.30');
    expect([end.getHours(), end.getMinutes()]).toEqual([23, 59]);
  });
});
