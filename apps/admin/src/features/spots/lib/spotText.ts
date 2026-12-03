import type { SpotDetail } from '@/api/spots/types';
import { calendarDate, daysBetween, kstDateString, kstToday } from '@/lib/calendarDate';
import { formatFullDate } from '@/lib/format';

// 노출 기간은 날짜만 있고 시작일 00:00~종료일 23:59(한국 시간). 「오늘」도 한국 시간 날짜로 셈

const pad = (value: number) => String(value).padStart(2, '0');

/** 스팟 ID 표기(기능명세 9.4.13 상세 동작 1 「#S-0012」: 4자리까지 0을 채움) */
export const spotCode = (id: string) => `#S-${id.padStart(4, '0')}`;

const monthDayDots = (date: string) => {
  const day = calendarDate(date);
  return `${pad(day.getMonth() + 1)}.${pad(day.getDate())}`;
};

/** 목록 노출 기간 「MM.DD」 두 개. 기간이 없으면 null(칸은 「-」, 기능명세 9.4.4 상세 동작 3) */
export const periodParts = (startDate: string | null, endDate: string | null) =>
  startDate && endDate ? { start: monthDayDots(startDate), end: monthDayDots(endDate) } : null;

/** 시작일을 1일째로 셀 때 오늘(한국 시간)이 며칠째인지 */
export const elapsedDays = (startDate: string, now: Date) =>
  daysBetween(calendarDate(startDate), kstToday(now)) + 1;

const monthDay = (date: string) => {
  const day = calendarDate(date);
  return `${day.getMonth() + 1}월 ${day.getDate()}일`;
};

/**
 * 성과 제목 옆 기간(기능명세 9.4.13 상세 동작 3)
 * 노출 중: 「11월 10일 - 오늘 (09일째)」. 종료: 「11월 10일 - 11월 30일」(명세 예시가 없어 경과일은 붙이지 않음)
 * 서버 집계 기간(첫날·마지막 날·경과일)이 있으면 그 값, 첫 집계 전이면 노출 기간과 오늘로 계산
 * 노출 중인데 서버 집계가 아직 오늘에 닿지 않았으면(자정 직후) 「오늘」 대신 그 마지막 날(경과일과 맞게)
 */
export const performancePeriodText = (spot: SpotDetail, now: Date) => {
  const period = spot.metrics?.period;
  const start = period?.start ?? spot.startDate;
  if (!start) return null;
  if (spot.status === 'active') {
    const days = pad(period?.days ?? elapsedDays(start, now));
    const last = period && period.last !== kstDateString(now) ? monthDay(period.last) : '오늘';
    return `${monthDay(start)} - ${last} (${days}일째)`;
  }
  const last = period?.last ?? spot.endDate;
  return last ? `${monthDay(start)} - ${monthDay(last)}` : null;
};

/**
 * 등록 정보의 노출 기간(기능명세 9.4.13 상세 동작 4)
 * 「2026.11.10 00:00 - 11.30 23:59 (12일 남음)」. 남은 기간은 노출 중일 때만, 종료일이 다른 해면 연도를 붙임
 */
export const registeredPeriodText = (spot: SpotDetail, now: Date) => {
  if (!spot.startDate || !spot.endDate) return null;
  const start = calendarDate(spot.startDate);
  const end = calendarDate(spot.endDate);
  const endText =
    end.getFullYear() === start.getFullYear() ? monthDayDots(spot.endDate) : formatFullDate(end);
  const period = `${formatFullDate(start)} 00:00 - ${endText} 23:59`;
  if (spot.status !== 'active') return period;
  return `${period} (${daysBetween(kstToday(now), end)}일 남음)`;
};

/** 천 단위 쉼표 */
export const formatCount = (value: number) => value.toLocaleString('ko-KR');

/**
 * 노출 대비 비율(서버가 계산한 퍼센트 값): 소수점 첫째 자리, 0.1% 미만이면 둘째 자리(기능명세 9.4.13 로직 2)
 * 0은 같은 자리 수로 「0.0%」
 */
export const percentText = (percent: number) => {
  // 0·음수·숫자 아님은 「0.0%」
  if (!(percent > 0)) return '0.0%';
  return `${percent.toFixed(percent < 0.1 ? 2 : 1)}%`;
};
