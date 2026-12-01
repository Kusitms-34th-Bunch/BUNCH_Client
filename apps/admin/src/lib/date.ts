/** 정지 종료일: 시작일을 1일째로 셀 때 N일째 23:59(기능명세 9.2.8 로직 1) */
export const suspensionEndDate = (start: Date, days: number) => {
  const end = new Date(start);
  end.setDate(end.getDate() + days - 1);
  end.setHours(23, 59, 0, 0);
  return end;
};
