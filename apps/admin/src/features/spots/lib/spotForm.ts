import { z } from 'zod';
import type { SpotDetail, SpotInput, SpotPlace } from '@/api/spots/types';
import { calendarDate, toDateString } from '@/lib/calendarDate';
import { formatFullDate } from '@/lib/format';

/** 등록·수정 폼 값(기능명세 9.4.6~9.4.9). 날짜는 하루 단위 달력 Date(「오늘」은 한국 시간 날짜, kstToday) */
export type SpotFormValues = {
  /** 미리보기·썸네일에 보이는 사진 주소(저장된 사진 주소 또는 새로 고른 파일의 data URL) */
  photoUrl: string | null;
  /** 새로 고른 사진 파일(저장된 사진을 그대로 두면 null) */
  photoFile: File | null;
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
const PHOTO_MAX_BYTES = 10 * 1024 * 1024;

export const isAllowedPhoto = (file: File) =>
  (PHOTO_TYPES as readonly string[]).includes(file.type) && file.size <= PHOTO_MAX_BYTES;

export const EMPTY_SPOT_FORM: SpotFormValues = {
  photoUrl: null,
  photoFile: null,
  name: '',
  intro: '',
  tags: [],
  place: null,
  locationGuide: '',
  linkUrl: '',
  start: null,
  end: null,
};

/** 임시 저장·수정할 스팟을 폼 값으로(기능명세 9.4.4 예외, 9.4.13 상세 동작 3). 날짜는 시간대 변환 없이 그 날짜 그대로 */
export const spotToForm = (spot: SpotDetail): SpotFormValues => ({
  photoUrl: spot.thumbnailUrl,
  photoFile: null,
  name: spot.name,
  intro: spot.intro,
  tags: spot.tags,
  place: spot.place,
  locationGuide: spot.locationGuide,
  linkUrl: spot.linkUrl ?? '',
  start: spot.startDate ? calendarDate(spot.startDate) : null,
  end: spot.endDate ? calendarDate(spot.endDate) : null,
});

const pad = (value: number) => String(value).padStart(2, '0');

/**
 * 요청 값으로: 날짜는 「YYYY-MM-DD」(서버가 시작일 00:00~종료일 23:59로 노출, 기능명세 9.4.9 로직 1), 빈 링크는 null
 * 사진은 새로 고른 파일만 보내고, 저장된 사진을 지웠는지는 hasPhoto로 알림
 */
export const formToInput = (values: SpotFormValues): SpotInput => {
  const link = values.linkUrl.trim();
  return {
    photoFile: values.photoFile,
    hasPhoto: values.photoUrl !== null,
    name: values.name.trim(),
    intro: values.intro.trim(),
    tags: values.tags,
    place: values.place,
    locationGuide: values.locationGuide.trim(),
    linkUrl: link === '' ? null : link,
    startDate: values.start ? toDateString(values.start) : null,
    endDate: values.end ? toDateString(values.end) : null,
  };
};

/**
 * 연결 링크 형식(기능명세 9.4.8 예외): 앞뒤 공백을 빼고 비어 있으면 통과(선택 입력), 쓰면 https://로 시작하고 호스트에 점이 있는 주소
 * (http·localhost는 막음). URL 파서는 「https:주소」도 받아 https:// 꼴을 따로 확인
 */
const linkSchema = z
  .string()
  .trim()
  .pipe(
    z.union([
      z.literal(''),
      z
        .string()
        .regex(/^https:\/\//i)
        .pipe(z.url({ hostname: /\./ })),
    ]),
  );

export const isValidLink = (text: string) => linkSchema.safeParse(text).success;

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

// 공백만 있으면 빈 칸으로 봄. 글자 수는 입력칸 maxLength(SPOT_LIMITS)가 막아 여기서 다시 보지 않음
const requiredText = z.string().trim().min(1);

/**
 * 「등록하기」 활성(기능명세 9.4.11 로직 2): 필수 항목이 모두 있고 링크 형식 오류가 없으면. 태그·링크는 선택
 * 칸별 오류 문구가 없어(링크도 aria-invalid만) 통과 여부만 씀
 */
const registerSchema = z.object({
  photoUrl: z.string(),
  name: requiredText,
  intro: requiredText,
  place: z.custom<SpotPlace>((value) => value !== null && value !== undefined),
  locationGuide: requiredText,
  linkUrl: linkSchema,
  start: z.instanceof(Date),
  end: z.instanceof(Date),
});

export const isRegisterReady = (values: SpotFormValues) => registerSchema.safeParse(values).success;

export const startOfDay = (date: Date) => {
  const day = new Date(date);
  day.setHours(0, 0, 0, 0);
  return day;
};

/**
 * 이어 쓰는 임시 저장의 지난 날짜 비우기(기능명세 9.4.9 「시작일은 오늘부터」)
 * 달력은 새로 고를 때만 지난 날을 막아 저장된 지난 날짜로 등록되는 것 방지. 수정 화면에는 미적용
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

/** 입력칸 표시 「2026.11.25(수) 00:00」(기능명세 9.4.9 상세 동작 5) */
export const formatFieldDate = (time: '00:00' | '23:59') => (date: Date) =>
  `${formatFullDate(date)}(${WEEKDAYS[date.getDay()]}) ${time}`;

/** 등록 확인 설명(기능명세 9.4.12 상세 동작 3). 종료일은 시작일과 같은 해면 연도 생략(명세 예시) */
export const registerConfirmText = (start: Date, end: Date) => {
  const endDate =
    start.getFullYear() === end.getFullYear()
      ? `${pad(end.getMonth() + 1)}.${pad(end.getDate())}`
      : formatFullDate(end);
  return `${formatFullDate(start)} (${WEEKDAYS[start.getDay()]}) 00:00부터 ${endDate} (${WEEKDAYS[end.getDay()]}) 23:59까지 피드에 노출돼요. 노출 중에도 수정할 수 있어요.`;
};
