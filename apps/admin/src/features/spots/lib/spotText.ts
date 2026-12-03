import type { SpotDetail } from '@/api/spots/types';
import { formatDateTimeParts, formatFullDate } from '@/lib/format';

const DAY_MS = 24 * 60 * 60 * 1000;

/** 스팟 ID 표기(기능명세 9.4.13 상세 동작 1 「#S-0012」: 4자리까지 0을 채움) */
export const spotCode = (id: string) => `#S-${id.padStart(4, '0')}`;

/** 목록 노출 기간 「MM.DD」 두 개. 기간이 없으면 null(칸은 「-」, 기능명세 9.4.4 상세 동작 3) */
export const periodParts = (startAt: string | null, endAt: string | null) =>
  startAt && endAt
    ? { start: formatDateTimeParts(startAt).date, end: formatDateTimeParts(endAt).date }
    : null;

// 날짜만 비교(시각 무시)
const dayIndex = (date: Date) =>
  Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS);

/** 시작일을 1일째로 셀 때 오늘이 며칠째인지 */
export const elapsedDays = (startAt: string, now: Date) =>
  dayIndex(now) - dayIndex(new Date(startAt)) + 1;

/** 하루평균 계산의 경과일: 노출 중은 오늘까지, 종료는 종료일까지(시작일 1일째) */
export const metricDays = (spot: SpotDetail, now: Date) => {
  if (!spot.startAt) return 1;
  const last = spot.status === 'active' || !spot.endAt ? now : new Date(spot.endAt);
  return Math.max(dayIndex(last) - dayIndex(new Date(spot.startAt)) + 1, 1);
};

const monthDay = (iso: string) => {
  const date = new Date(iso);
  return `${date.getMonth() + 1}월 ${date.getDate()}일`;
};

/**
 * 성과 제목 옆 기간(기능명세 9.4.13 상세 동작 3)
 * 노출 중: 「11월 10일 - 오늘 (09일째)」. 종료: 「11월 10일 - 11월 30일」(명세 예시가 없어 경과일은 붙이지 않음)
 */
export const performancePeriodText = (spot: SpotDetail, now: Date) => {
  if (!spot.startAt || !spot.endAt) return null;
  if (spot.status === 'active') {
    const days = String(elapsedDays(spot.startAt, now)).padStart(2, '0');
    return `${monthDay(spot.startAt)} - 오늘 (${days}일째)`;
  }
  return `${monthDay(spot.startAt)} - ${monthDay(spot.endAt)}`;
};

/**
 * 등록 정보의 노출 기간(기능명세 9.4.13 상세 동작 4)
 * 「2026.11.10 00:00 - 11.30 23:59 (12일 남음)」. 남은 기간은 노출 중일 때만, 종료일이 다른 해면 연도를 붙임
 */
export const registeredPeriodText = (spot: SpotDetail, now: Date) => {
  if (!spot.startAt || !spot.endAt) return null;
  const start = new Date(spot.startAt);
  const end = new Date(spot.endAt);
  const startParts = formatDateTimeParts(spot.startAt);
  const endParts = formatDateTimeParts(spot.endAt);
  const endDate = end.getFullYear() === start.getFullYear() ? endParts.date : formatFullDate(end);
  const period = `${formatFullDate(start)} ${startParts.time} - ${endDate} ${endParts.time}`;
  if (spot.status !== 'active') return period;
  return `${period} (${dayIndex(end) - dayIndex(now)}일 남음)`;
};

/** 천 단위 쉼표 */
export const formatCount = (value: number) => value.toLocaleString('ko-KR');

/** 하루평균 = 노출 수 ÷ 경과일, 정수로 반올림(기능명세 9.4.13 로직 2) */
export const dailyAverage = (impressions: number, days: number) =>
  formatCount(Math.round(impressions / Math.max(days, 1)));

/** 노출 대비 비율: 소수점 첫째 자리, 0.1% 미만이면 둘째 자리(기능명세 9.4.13 로직 2) */
export const ratioText = (part: number, impressions: number) => {
  if (impressions === 0 || part === 0) return '0%';
  const percent = (part / impressions) * 100;
  return `${percent.toFixed(percent < 0.1 ? 2 : 1)}%`;
};
