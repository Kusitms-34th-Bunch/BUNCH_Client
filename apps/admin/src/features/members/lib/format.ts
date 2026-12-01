const pad = (value: number) => String(value).padStart(2, '0');

/** 「MM.DD HH:MM」의 날짜·시간 부분 */
export const formatDateTimeParts = (iso: string) => {
  const date = new Date(iso);
  return {
    date: `${pad(date.getMonth() + 1)}.${pad(date.getDate())}`,
    time: `${pad(date.getHours())}:${pad(date.getMinutes())}`,
  };
};

/** 「MM.DD HH:MM」 */
export const formatDateTime = (iso: string) => {
  const { date, time } = formatDateTimeParts(iso);
  return `${date} ${time}`;
};

/** 「YYYY.MM.DD」 */
export const formatFullDate = (date: Date) =>
  `${date.getFullYear()}.${pad(date.getMonth() + 1)}.${pad(date.getDate())}`;

/** 정지 종료일: 시작일을 1일째로 셀 때 N일째 23:59(9.2.8 로직 1) */
export const suspensionEndDate = (start: Date, days: number) => {
  const end = new Date(start);
  end.setDate(end.getDate() + days - 1);
  end.setHours(23, 59, 0, 0);
  return end;
};
