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
