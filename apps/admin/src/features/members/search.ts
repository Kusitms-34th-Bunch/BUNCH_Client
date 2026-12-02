import type { BunchesParams } from '@/api/bunches';
import type { MembersParams } from '@/api/members';
import type { SuspensionStatus } from '@/api/types';
import { pickSearchId } from '@/lib/searchParams';
import type { SuspensionTab } from './model';

/** URL에 남기는 목록 조건(members.spec.md 「사용자 흐름과 route」). 기본값은 URL에서 빠짐 */
export type SuspensionsSearch = {
  tab?: 'bunches' | undefined;
  status?: 'suspended' | 'released' | undefined;
  q?: string | undefined;
  sort?: 'releaseSoon' | undefined;
  page?: number | undefined;
  /** 들어오는 순간 열 상세(지금 탭의 회원·번치 ID, 신고 상세 누적 신고에서 옴). 연 뒤 주소에서 지움 */
  open?: string | undefined;
  /** 상세 대신 신고 내역부터 보여 줌 */
  view?: 'reports' | undefined;
};

/** route 경계에서 검사, 잘못된 값은 기본값(빠짐)으로 처리 */
export const validateSuspensionsSearch = (search: Record<string, unknown>): SuspensionsSearch => {
  const page = Number(search.page);
  // 라우터는 주소의 값을 JSON으로 읽어 숫자만 있는 검색어(?q=123)가 숫자로 들어옴
  const q =
    typeof search.q === 'string' || typeof search.q === 'number' ? String(search.q).trim() : '';
  const status =
    search.status === 'suspended' || search.status === 'released' ? search.status : undefined;
  return {
    tab: search.tab === 'bunches' ? 'bunches' : undefined,
    status,
    q: q === '' ? undefined : q,
    // 해제 임박순은 정지 중에서만(기능명세 9.2.3 로직 4)
    sort: search.sort === 'releaseSoon' && status === 'suspended' ? 'releaseSoon' : undefined,
    page: Number.isInteger(page) && page > 1 ? page : undefined,
    open: pickSearchId(search.open),
    // 신고 내역부터 보여 주기는 열 대상이 있을 때만
    view: search.view === 'reports' && pickSearchId(search.open) ? 'reports' : undefined,
  };
};

export type SuspensionsView = {
  tab: SuspensionTab;
  params: MembersParams & BunchesParams;
};

/** URL 조건과 한 페이지 행 수를 화면 탭·요청 값으로(빠진 값은 기본값) */
export const toSuspensionsView = (search: SuspensionsSearch, size: number): SuspensionsView => {
  const status: SuspensionStatus = search.status ?? 'all';
  return {
    tab: search.tab ?? 'members',
    params: {
      status,
      q: search.q ?? '',
      sort: status === 'suspended' && search.sort === 'releaseSoon' ? 'releaseSoon' : 'latest',
      page: search.page ?? 1,
      size,
    },
  };
};
