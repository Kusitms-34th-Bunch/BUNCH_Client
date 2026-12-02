/** 정지 종료일: 시작일을 1일째로 셀 때 N일째 23:59(기능명세 9.2.8 로직 1) */
export const suspensionEndDate = (start: Date, days: number) => {
  const end = new Date(start);
  end.setDate(end.getDate() + days - 1);
  end.setHours(23, 59, 0, 0);
  return end;
};

/** ISO 일시 기준 최신순으로 정렬한 새 배열(처리 이력·신고 내역) */
export const newestFirst = <T>(items: T[], at: (item: T) => string) =>
  [...items].sort((a, b) => new Date(at(b)).getTime() - new Date(at(a)).getTime());
