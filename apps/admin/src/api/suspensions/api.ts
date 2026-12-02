// 정지 대상(회원·번치) 요청 함수(React·TanStack Query와 무관). 서버 응답을 zod로 검사하고 화면 타입으로 바꿈
// 기능명세 9.2, API 명세 「어드민 정지 회원·번치」, 백엔드 확인 대기 항목은 members.spec.md 「API 계약」

import type {
  ReceivedReportsFilter,
  ReceivedReportsPage,
  SuspensionSort,
  SuspensionStatus,
} from '../types';
import type {
  BunchDetail,
  BunchesParams,
  BunchesResult,
  MemberDetail,
  MembersParams,
  MembersResult,
  SuspensionCounts,
} from './types';
import { requestData } from '../http';
import { reasonToServer, statusToServer } from '../serverValues';
import { toBunchDetail, toBunchRow, toMemberDetail, toMemberRow, toReceivedPage } from './mappers';
import {
  bunchDetailSchema,
  bunchListSchema,
  emptySchema,
  memberListSchema,
  memberDetailSchema,
  receivedReportListSchema,
} from './schemas';

const STATUS_TO_SERVER: Record<SuspensionStatus, 'ALL' | 'SUSPENDED' | 'RELEASED'> = {
  all: 'ALL',
  suspended: 'SUSPENDED',
  released: 'RELEASED',
};
const SORT_TO_SERVER: Record<SuspensionSort, 'LATEST' | 'RELEASE_SOON'> = {
  latest: 'LATEST',
  releaseSoon: 'RELEASE_SOON',
};
// 서버 한도(API 명세): 한 페이지 최대 100행, 검색어 최대 50자
const MAX_PAGE_SIZE = 100;
const MAX_QUERY_LENGTH = 50;
// 받은 신고 내역 한 번에 받는 수(서버 최대 50)
const REPORTS_PAGE_SIZE = 50;

const listSearchParams = (params: MembersParams | BunchesParams) => {
  const searchParams: Record<string, string | number> = {
    status: STATUS_TO_SERVER[params.status],
    sort: SORT_TO_SERVER[params.sort],
    page: params.page,
    size: Math.min(MAX_PAGE_SIZE, params.size),
  };
  const query = params.q.trim().slice(0, MAX_QUERY_LENGTH);
  if (query !== '') searchParams.query = query;
  return searchParams;
};

const withSignal = (signal?: AbortSignal) => (signal ? { signal } : {});

/** 정지 회원 목록(`GET /api/v1/admin/members`, 9.2.2~9.2.3) */
export async function getMembers(
  params: MembersParams,
  signal?: AbortSignal,
): Promise<MembersResult> {
  const data = await requestData('v1/admin/members', memberListSchema, 'adminMembers', {
    searchParams: listSearchParams(params),
    ...withSignal(signal),
  });
  return {
    items: data.items.map(toMemberRow),
    total: data.totalCount,
    pageCount: Math.max(1, Math.ceil(data.totalCount / Math.min(MAX_PAGE_SIZE, params.size))),
  };
}

/** 정지 번치 목록(`GET /api/v1/admin/bunches`, 9.2.6~9.2.7) */
export async function getBunches(
  params: BunchesParams,
  signal?: AbortSignal,
): Promise<BunchesResult> {
  const data = await requestData('v1/admin/bunches', bunchListSchema, 'adminBunches', {
    searchParams: listSearchParams(params),
    ...withSignal(signal),
  });
  return {
    items: data.items.map(toBunchRow),
    total: data.totalCount,
    pageCount: Math.max(1, Math.ceil(data.totalCount / Math.min(MAX_PAGE_SIZE, params.size))),
  };
}

/**
 * 「회원」·「번치」 탭 건수(9.2.1). 목록 응답의 tabCounts(선택한 상태 기준, 검색어 미반영)를 1행만 받아 씀
 * 목록과 따로 받아 검색어·정렬·페이지가 바뀔 때 다시 받지 않음
 */
export async function getSuspensionCounts(
  status: SuspensionStatus,
  signal?: AbortSignal,
): Promise<SuspensionCounts> {
  const data = await requestData('v1/admin/members', memberListSchema, 'adminSuspensionCounts', {
    searchParams: { status: STATUS_TO_SERVER[status], page: 1, size: 1 },
    ...withSignal(signal),
  });
  return data.tabCounts;
}

/** 정지 회원 상세(`GET /api/v1/admin/members/{memberId}`, 9.2.4) */
export async function getMemberDetail(id: string, signal?: AbortSignal): Promise<MemberDetail> {
  const data = await requestData(
    `v1/admin/members/${encodeURIComponent(id)}`,
    memberDetailSchema,
    'adminMemberDetail',
    withSignal(signal),
  );
  return toMemberDetail(data);
}

/** 정지 번치 상세(`GET /api/v1/admin/bunches/{bunchId}`, 9.2.8) */
export async function getBunchDetail(id: string, signal?: AbortSignal): Promise<BunchDetail> {
  const data = await requestData(
    `v1/admin/bunches/${encodeURIComponent(id)}`,
    bunchDetailSchema,
    'adminBunchDetail',
    withSignal(signal),
  );
  return toBunchDetail(data);
}

const reportsSearchParams = (filter: ReceivedReportsFilter, cursor: string | null) => {
  const searchParams: Record<string, string | number> = { size: REPORTS_PAGE_SIZE };
  if (filter.status !== 'all') searchParams.status = statusToServer(filter.status);
  if (filter.reason !== 'all') searchParams.reason = reasonToServer(filter.reason);
  if (cursor !== null) searchParams.cursor = cursor;
  return searchParams;
};

/** 회원이 받은 신고 내역(`GET /api/v1/admin/members/{memberId}/reports`, 9.2.5). 커서로 이어 받음 */
export async function getMemberReports(
  id: string,
  filter: ReceivedReportsFilter,
  cursor: string | null,
  signal?: AbortSignal,
): Promise<ReceivedReportsPage> {
  const data = await requestData(
    `v1/admin/members/${encodeURIComponent(id)}/reports`,
    receivedReportListSchema,
    'adminMemberReports',
    { searchParams: reportsSearchParams(filter, cursor), ...withSignal(signal) },
  );
  return toReceivedPage(data);
}

/** 번치 번들 신고 내역(`GET /api/v1/admin/bunches/{bunchId}/reports`, 9.2.9). 커서로 이어 받음 */
export async function getBunchReports(
  id: string,
  filter: ReceivedReportsFilter,
  cursor: string | null,
  signal?: AbortSignal,
): Promise<ReceivedReportsPage> {
  const data = await requestData(
    `v1/admin/bunches/${encodeURIComponent(id)}/reports`,
    receivedReportListSchema,
    'adminBunchReports',
    { searchParams: reportsSearchParams(filter, cursor), ...withSignal(signal) },
  );
  return toReceivedPage(data);
}

/** 회원 이용 정지 해제(`POST …/members/{memberId}/suspension/release`, 9.2.6). 이미 해제됐으면 409 ADMIN_002 */
export async function removeSuspension(id: string): Promise<void> {
  await requestData(
    `v1/admin/members/${encodeURIComponent(id)}/suspension/release`,
    emptySchema,
    'adminMemberRelease',
    { method: 'post' },
  );
}

/** 번치 이용 정지 해제(`POST …/bunches/{bunchId}/suspension/release`, 9.2.10). 이미 해제됐으면 409 ADMIN_002 */
export async function removeBunchSuspension(id: string): Promise<void> {
  await requestData(
    `v1/admin/bunches/${encodeURIComponent(id)}/suspension/release`,
    emptySchema,
    'adminBunchRelease',
    { method: 'post' },
  );
}
