import { describe, expect, it } from 'vitest';
import { suspensionEndDate } from '@/lib/date';
import { formatDateTime, formatFullDate } from './format';

describe('format', () => {
  it('일시를 「MM.DD HH:MM」로 보여 준다', () => {
    expect(formatDateTime(new Date(2026, 10, 1, 15, 3).toISOString())).toBe('11.01 15:03');
  });

  it('정지 종료일은 시작일을 1일째로 셀 때 N일째 23:59다', () => {
    const end = suspensionEndDate(new Date(2026, 10, 1, 10, 0), 30);
    expect(formatFullDate(end)).toBe('2026.11.30');
    expect([end.getHours(), end.getMinutes()]).toEqual([23, 59]);
  });
});
