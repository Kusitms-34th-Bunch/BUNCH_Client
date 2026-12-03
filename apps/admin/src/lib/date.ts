/** ISO 일시 기준 최신순으로 정렬한 새 배열(처리 이력·신고 내역) */
export const newestFirst = <T>(items: T[], at: (item: T) => string) =>
  [...items].sort((a, b) => new Date(at(b)).getTime() - new Date(at(a)).getTime());
