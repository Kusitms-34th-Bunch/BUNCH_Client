import type { ReportResult, ReportsParams } from '@/api/reports/types';
import type { ReportReason, ReportStatus, ReportTarget } from '@/api/types';
import { pickSearchId } from '@/lib/searchParams';
import { REPORT_REASONS, REPORT_RESULTS, REPORT_STATUSES, REPORT_TARGETS } from './model';

/** URL에 남기는 목록 조건(reports.spec.md 「사용자 흐름과 route」). 기본값은 URL에서 빠짐 */
export type ReportsSearch = {
  tab?: Exclude<ReportStatus, 'received'> | undefined;
  target?: ReportTarget | undefined;
  reason?: ReportReason | undefined;
  result?: ReportResult | undefined;
  q?: string | undefined;
  sort?: 'oldest' | undefined;
  page?: number | undefined;
  /** 들어오는 순간 열 신고 상세(회원・번치 관리 신고 내역 카드에서 옴). 연 뒤 주소에서 지움 */
  report?: string | undefined;
};

const pick = <T extends string>(values: readonly T[], value: unknown): T | undefined =>
  values.find((item) => item === value);

/** route 경계에서 검사, 잘못된 값은 기본값(빠짐)으로 처리 */
export const validateReportsSearch = (search: Record<string, unknown>): ReportsSearch => {
  const tab = pick(REPORT_STATUSES, search.tab);
  const page = Number(search.page);
  // 라우터는 주소의 값을 JSON으로 읽어 숫자만 있는 검색어(?q=123)가 숫자로 들어옴
  const q =
    typeof search.q === 'string' || typeof search.q === 'number' ? String(search.q).trim() : '';
  return {
    tab: tab === 'received' ? undefined : tab,
    target: pick(REPORT_TARGETS, search.target),
    reason: pick(REPORT_REASONS, search.reason),
    // 처리 결과는 「조치」 탭에서만(기능명세 9.3.2 로직 3)
    result: tab === 'actioned' ? pick(REPORT_RESULTS, search.result) : undefined,
    q: q === '' ? undefined : q,
    sort: search.sort === 'oldest' ? 'oldest' : undefined,
    page: Number.isInteger(page) && page > 1 ? page : undefined,
    report: pickSearchId(search.report),
  };
};

/** URL 조건과 한 페이지 행 수를 요청 값으로(빠진 값은 기본값) */
export const toReportsParams = (search: ReportsSearch, size: number): ReportsParams => ({
  tab: search.tab ?? 'received',
  target: search.target ?? 'all',
  reason: search.reason ?? 'all',
  result: search.tab === 'actioned' ? (search.result ?? 'all') : 'all',
  q: search.q ?? '',
  sort: search.sort ?? 'latest',
  page: search.page ?? 1,
  size,
});
