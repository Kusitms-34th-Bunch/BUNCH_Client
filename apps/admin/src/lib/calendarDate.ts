// 날짜만 있는 값(「YYYY-MM-DD」, 한국 시간 날짜) 다루기. 시각·시간대를 거치지 않아 어느 브라우저 시간대에서도 같은 날짜
// 달력 Date는 그 날짜의 브라우저 시간대 0시로 만들고 연·월·일 getter로만 읽음

const pad = (value: number) => String(value).padStart(2, '0');

const KST_DATE = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Seoul',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** 그 시각의 한국 시간 날짜 「YYYY-MM-DD」. 지역별 표기 순서에 기대지 않게 조각으로 조합 */
export const kstDateString = (now: Date) => {
  const part = (type: 'year' | 'month' | 'day') =>
    KST_DATE.formatToParts(now).find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
};

/** 「YYYY-MM-DD」 → 그 날짜의 달력 Date */
export const calendarDate = (date: string) => {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year ?? 0, (month ?? 1) - 1, day ?? 1);
};

/** 달력 Date → 「YYYY-MM-DD」 */
export const toDateString = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** 한국 시간 기준 오늘(달력 Date) */
export const kstToday = (now: Date) => calendarDate(kstDateString(now));

const DAY_MS = 24 * 60 * 60 * 1000;

/** 두 달력 Date의 날짜 차이(b - a, 일). 서머타임과 무관하게 UTC 날짜로 셈 */
export const daysBetween = (a: Date, b: Date) =>
  Math.round(
    (Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) -
      Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) /
      DAY_MS,
  );
