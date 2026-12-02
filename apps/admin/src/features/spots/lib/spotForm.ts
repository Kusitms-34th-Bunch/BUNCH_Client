import type { SpotDetail, SpotInput, SpotPlace } from '@/api/spots/types';
import { formatFullDate } from '@/lib/format';

/** 등록·수정 폼 값(기능명세 9.4.6~9.4.9). 날짜는 하루 단위로 고르고 시각은 보낼 때 붙임 */
export type SpotFormValues = {
  photoUrl: string | null;
  name: string;
  intro: string;
  tags: string[];
  place: SpotPlace | null;
  locationGuide: string;
  linkUrl: string;
  start: Date | null;
  end: Date | null;
};

/** 글자 수·개수 제한(기능명세 9.4.7·9.4.8) */
export const SPOT_LIMITS = {
  name: 15,
  intro: 20,
  tagCount: 4,
  tagLength: 10,
  locationGuide: 25,
} as const;

/** 대표 사진 조건(기능명세 9.4.6 로직 1): JPG·PNG, 10MB 이하 */
export const PHOTO_TYPES = ['image/jpeg', 'image/png'] as const;
export const PHOTO_MAX_BYTES = 10 * 1024 * 1024;

export const isAllowedPhoto = (file: File) =>
  (PHOTO_TYPES as readonly string[]).includes(file.type) && file.size <= PHOTO_MAX_BYTES;

export const EMPTY_SPOT_FORM: SpotFormValues = {
  photoUrl: null,
  name: '',
  intro: '',
  tags: [],
  place: null,
  locationGuide: '',
  linkUrl: '',
  start: null,
  end: null,
};

const toDay = (iso: string | null) => {
  if (iso === null) return null;
  const date = new Date(iso);
  date.setHours(0, 0, 0, 0);
  return date;
};

/** 임시 저장·수정할 스팟을 폼 값으로(기능명세 9.4.4 예외, 9.4.13 상세 동작 3) */
export const spotToForm = (spot: SpotDetail): SpotFormValues => ({
  photoUrl: spot.thumbnailUrl,
  name: spot.name,
  intro: spot.intro,
  tags: spot.tags,
  place: spot.place,
  locationGuide: spot.locationGuide,
  linkUrl: spot.linkUrl ?? '',
  start: toDay(spot.startAt),
  end: toDay(spot.endAt),
});

const at = (date: Date, hours: number, minutes: number) => {
  const next = new Date(date);
  next.setHours(hours, minutes, 0, 0);
  return next.toISOString();
};

const sameDay = (date: Date, iso: string | null) =>
  iso !== null && toDay(iso)?.getTime() === date.getTime();

/**
 * 요청 값으로: 시작 00:00, 종료 23:59(기능명세 9.4.9 로직 1), 빈 링크는 null
 * 수정할 때 날짜를 그대로 두면 원래 시각을 보냄(노출 중지로 종료 시각이 23:59가 아닌 스팟을 고치지 않았는데 바꾸지 않게)
 */
export const formToInput = (
  values: SpotFormValues,
  original?: { startAt: string | null; endAt: string | null },
): SpotInput => {
  const link = values.linkUrl.trim();
  const keep = (date: Date, iso: string | null | undefined) =>
    iso !== undefined && sameDay(date, iso) ? iso : null;
  return {
    photoUrl: values.photoUrl,
    name: values.name.trim(),
    intro: values.intro.trim(),
    tags: values.tags,
    place: values.place,
    locationGuide: values.locationGuide.trim(),
    linkUrl: link === '' ? null : link,
    startAt: values.start
      ? (keep(values.start, original?.startAt) ?? at(values.start, 0, 0))
      : null,
    endAt: values.end ? (keep(values.end, original?.endAt) ?? at(values.end, 23, 59)) : null,
  };
};

/**
 * 연결 링크 형식(기능명세 9.4.8 예외): 비어 있으면 통과(선택 입력), 쓰면 http(s)://로 시작하는 주소
 * 명세 예시는 「https:// 없음」뿐이라 http도 받음
 */
export const isValidLink = (text: string) => {
  const value = text.trim();
  if (value === '') return true;
  if (!/^https?:\/\//i.test(value)) return false;
  try {
    return new URL(value).hostname.includes('.');
  } catch {
    return false;
  }
};

/** 「임시저장」 활성(기능명세 9.4.11 로직 1): 입력값이 하나라도 있으면 */
export const hasAnyValue = (values: SpotFormValues) =>
  values.photoUrl !== null ||
  values.name.trim() !== '' ||
  values.intro.trim() !== '' ||
  values.tags.length > 0 ||
  values.place !== null ||
  values.locationGuide.trim() !== '' ||
  values.linkUrl.trim() !== '' ||
  values.start !== null ||
  values.end !== null;

/** 「등록하기」 활성(기능명세 9.4.11 로직 2): 필수 항목이 모두 있고 링크 형식 오류가 없으면 */
export const isRegisterReady = (values: SpotFormValues) =>
  values.photoUrl !== null &&
  values.name.trim() !== '' &&
  values.intro.trim() !== '' &&
  values.place !== null &&
  values.locationGuide.trim() !== '' &&
  values.start !== null &&
  values.end !== null &&
  isValidLink(values.linkUrl);

/** 오늘 0시 */
export const startOfDay = (date: Date) => {
  const day = new Date(date);
  day.setHours(0, 0, 0, 0);
  return day;
};

/**
 * 이어 쓰는 임시 저장의 지난 날짜 비우기(기능명세 9.4.9 「시작일은 오늘부터」, 2026-12-03 사용자 결정)
 * 달력은 새로 고를 때만 지난 날을 막아, 저장해 둔 지난 날짜로 등록되지 않게 비워 다시 고르게 함. 수정 화면에는 쓰지 않음
 */
export const clearPastDates = (values: SpotFormValues, today: Date): SpotFormValues => {
  const firstDay = startOfDay(today);
  return {
    ...values,
    start: values.start && values.start < firstDay ? null : values.start,
    end: values.end && values.end < firstDay ? null : values.end,
  };
};

/** 빠른 선택(기능명세 9.4.9 로직 2): 오늘을 1일째로 셀 때 (7×N)일째가 종료일 */
export const quickPeriod = (weeks: number, today: Date) => {
  const start = startOfDay(today);
  const end = new Date(start);
  end.setDate(end.getDate() + weeks * 7 - 1);
  return { start, end };
};

export const QUICK_WEEKS = [1, 2, 4] as const;

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
const pad = (value: number) => String(value).padStart(2, '0');

/** 입력칸 표시 「2026.11.25(수) 00:00」(기능명세 9.4.9 상세 동작 5) */
export const formatFieldDate = (time: '00:00' | '23:59') => (date: Date) =>
  `${formatFullDate(date)}(${WEEKDAYS[date.getDay()]}) ${time}`;

/**
 * 등록 확인 설명(기능명세 9.4.12 상세 동작 3)
 * 예: 「2026.11.20 (금) 00:00부터 12.03 (목) 23:59까지 피드에 노출돼요. 노출 중에도 수정할 수 있어요.」
 * 종료일은 시작일과 같은 해면 연도를 뺌(명세 예시), 해가 바뀌면 연도를 붙임
 */
export const registerConfirmText = (start: Date, end: Date) => {
  const endDate =
    start.getFullYear() === end.getFullYear()
      ? `${pad(end.getMonth() + 1)}.${pad(end.getDate())}`
      : formatFullDate(end);
  return `${formatFullDate(start)} (${WEEKDAYS[start.getDay()]}) 00:00부터 ${endDate} (${WEEKDAYS[end.getDay()]}) 23:59까지 피드에 노출돼요. 노출 중에도 수정할 수 있어요.`;
};
