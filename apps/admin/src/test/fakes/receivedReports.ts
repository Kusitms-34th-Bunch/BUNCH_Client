// 테스트 전용: 받은 신고 내역 응답 흉내(서버처럼 필터로 거르고 커서로 나눔). 회원·번치 가짜 서버가 함께 씀
import type {
  ReceivedReportsFilter,
  ReceivedReportsPage,
  ReportCounts,
  ReportItem,
  ReportStatus,
} from '@/api/types';

const PAGE_SIZE = 50;
const STATUSES: ReportStatus[] = ['received', 'reviewing', 'actioned', 'dismissed'];

export const pageReports = (
  reports: ReportItem[],
  filter: ReceivedReportsFilter,
  cursor: string | null,
): ReceivedReportsPage => {
  const matched = reports.filter(
    (report) =>
      (filter.status === 'all' || report.status === filter.status) &&
      (filter.reason === 'all' || report.reason === filter.reason),
  );
  const start = cursor === null ? 0 : Number(cursor);
  const end = start + PAGE_SIZE;
  return {
    items: matched.slice(start, end),
    statusCounts: Object.fromEntries(
      STATUSES.map((status) => [
        status,
        reports.filter((report) => report.status === status).length,
      ]),
    ) as Record<ReportStatus, number>,
    nextCursor: end < matched.length ? String(end) : null,
  };
};

export const countReports = (
  reports: ReportItem[],
  duplicate: number,
  selfDeleted: number,
): ReportCounts => ({
  total: reports.length,
  actioned: reports.filter((report) => report.status === 'actioned').length,
  dismissed: reports.filter((report) => report.status === 'dismissed').length,
  duplicate,
  selfDeleted,
});
