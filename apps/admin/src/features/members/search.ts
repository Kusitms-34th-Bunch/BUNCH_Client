import {
  REPORT_REASONS,
  REPORT_STATUSES,
  type MembersParams,
  type ReportReason,
  type ReportStatus,
} from './model';

/** URL에 남기는 목록 조건(members.spec.md 「사용자 흐름과 route」). 기본값은 URL에서 빠짐 */
export type MembersSearch = {
  tab?: ReportStatus | undefined;
  reason?: ReportReason | undefined;
  q?: string | undefined;
  sort?: 'oldest' | undefined;
  page?: number | undefined;
};

const pick = <T extends string>(values: readonly T[], value: unknown): T | undefined =>
  values.find((item) => item === value);

/** route 경계에서 검사, 잘못된 값은 기본값(빠짐)으로 처리 */
export const validateMembersSearch = (search: Record<string, unknown>): MembersSearch => {
  const tab = pick(REPORT_STATUSES, search.tab);
  const page = Number(search.page);
  const q = typeof search.q === 'string' ? search.q.trim() : '';
  return {
    tab: tab === 'received' ? undefined : tab,
    reason: pick(REPORT_REASONS, search.reason),
    q: q === '' ? undefined : q,
    sort: search.sort === 'oldest' ? 'oldest' : undefined,
    page: Number.isInteger(page) && page > 1 ? page : undefined,
  };
};

/** URL 조건과 한 페이지 행 수를 요청 값으로(빠진 값은 기본값) */
export const toMembersParams = (search: MembersSearch, size: number): MembersParams => ({
  tab: search.tab ?? 'received',
  reason: search.reason ?? 'all',
  q: search.q ?? '',
  sort: search.sort ?? 'latest',
  page: search.page ?? 1,
  size,
});
