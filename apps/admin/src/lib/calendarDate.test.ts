import { describe, expect, it } from 'vitest';
import { calendarDate, daysBetween, kstDateString, kstToday, toDateString } from './calendarDate';

describe('calendarDate', () => {
  it('「YYYY-MM-DD」를 그 날짜로 읽고 다시 같은 문자열로', () => {
    const date = calendarDate('2026-12-03');
    expect([date.getFullYear(), date.getMonth() + 1, date.getDate()]).toEqual([2026, 12, 3]);
    expect(toDateString(date)).toBe('2026-12-03');
  });

  it('한국 시간 날짜는 브라우저 시간대와 관계없이 서울 기준', () => {
    // UTC 12-02 16:00 = 한국 12-03 01:00
    expect(kstDateString(new Date('2026-12-02T16:00:00Z'))).toBe('2026-12-03');
    expect(toDateString(kstToday(new Date('2026-12-02T14:59:00Z')))).toBe('2026-12-02');
  });

  it('날짜 차이는 시각 없이 날짜로 셈', () => {
    expect(daysBetween(calendarDate('2026-11-28'), calendarDate('2026-12-03'))).toBe(5);
    expect(daysBetween(calendarDate('2026-12-03'), calendarDate('2026-12-03'))).toBe(0);
  });
});
