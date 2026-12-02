// 신고 요청 함수(React·TanStack Query와 무관). 서버 응답을 zod로 검사하고(생성 타입과 satisfies) 화면 타입으로 바꿈
// 기능명세 9.3, API 명세 「어드민 신고」, 백엔드 확인 대기 항목은 reports.spec.md 「API 계약」

import type { components } from '@app/api-core/generated';
import type { ReportStatus } from '../types';
import { requestData } from '../http';
import { periodToServer, reasonToServer, statusToServer, targetToServer } from '../serverValues';
import { autoCloseOf, newestFirst, toDetail, toEntry, toRow, type ServerDetail } from './mappers';
import {
  emptySchema,
  pendingCountSchema,
  reportDetailSchema,
  reportHistorySchema,
  reportListSchema,
  suspensionPreviewSchema,
} from './schemas';
import {
  AutoClosedError,
  isAlreadyHandled,
  type AutoClose,
  type ProcessReportInput,
  type ReportDetail,
  type ReportsParams,
  type ReportsResult,
} from './types';

type Schemas = components['schemas'];

const STATUSES: ReportStatus[] = ['received', 'reviewing', 'actioned', 'dismissed'];

/** 신고 목록(`GET /api/v1/admin/reports`, 기능명세 9.3.1~9.3.3). 탭 건수는 필터와 관계없는 서버 값 */
export async function getReports(
  params: ReportsParams,
  signal?: AbortSignal,
): Promise<ReportsResult> {
  const searchParams: Record<string, string | number> = {
    status: statusToServer(params.tab),
    sort: params.sort === 'oldest' ? 'OLDEST' : 'LATEST',
    page: params.page,
    size: params.size,
  };
  if (params.target !== 'all') searchParams.type = targetToServer(params.target);
  if (params.reason !== 'all') searchParams.reason = reasonToServer(params.reason);
  if (params.q !== '') searchParams.query = params.q;
  if (params.tab === 'actioned' && params.result !== 'all') {
    searchParams.result = RESULT_TO_SERVER[params.result];
  }
  const data = await requestData('v1/admin/reports', reportListSchema, 'adminReports', {
    searchParams,
    ...(signal ? { signal } : {}),
  });
  const counts = Object.fromEntries(
    STATUSES.map((status) => [status, data.statusCounts[statusToServer(status)] ?? 0]),
  ) as Record<ReportStatus, number>;
  return {
    items: data.items.map(toRow),
    total: data.totalCount,
    pageCount: Math.max(1, Math.ceil(data.totalCount / params.size)),
    tabCounts: counts,
  };
}

/** 사이드바 「접수」 건수(`GET /api/v1/admin/reports/pending-count`, 9.3.1). 대상 수가 아니라 신고 수 */
export async function getPendingReportCount(signal?: AbortSignal): Promise<number> {
  const data = await requestData(
    'v1/admin/reports/pending-count',
    pendingCountSchema,
    'adminPendingReportCount',
    signal ? { signal } : undefined,
  );
  return data.count;
}

const fetchServerDetail = (id: string, signal?: AbortSignal) =>
  requestData(
    `v1/admin/reports/${encodeURIComponent(id)}`,
    reportDetailSchema,
    'adminReportDetail',
    signal ? { signal } : undefined,
  );

/** 이용 정지하면 함께 「조치」될 신고 수(정지 확인창 문장, 9.3.18·9.3.19). 처리할 수 있는 신고에서만 받음 */
const fetchPendingRelatedCount = async (
  detail: ServerDetail,
  autoClosed: AutoClose | null,
  signal?: AbortSignal,
) => {
  const processable =
    !detail.deleted &&
    autoClosed === null &&
    (detail.status === 'RECEIVED' || detail.status === 'REVIEWING');
  if (!processable) return 0;
  // 확인창 문장 하나에만 쓰는 값이라, 실패하면 상세 전체를 막지 않고 0건처럼 문장만 뺌(상세 조회는 상태를 바꾸는 요청이라 다시 열게 만들지 않음)
  try {
    const data = await requestData(
      `v1/admin/reports/${encodeURIComponent(String(detail.reportNo))}/suspension-preview`,
      suspensionPreviewSchema,
      'adminReportSuspensionPreview',
      signal ? { signal } : undefined,
    );
    return data.bulkCount;
  } catch (error) {
    if (signal?.aborted) throw error;
    return 0;
  }
};

/**
 * 신고 상세(`GET /api/v1/admin/reports/{reportNo}`, 9.3.4·9.3.8·9.3.11). 조회하면 서버가 그 대상의 「접수」를 「검토 중」으로 바꿈(9.3.1 로직 3)
 * 상세 응답에는 최근 신고 한 건만 있어 신고 내역(`/history`)과 일괄 처리 건수(`/suspension-preview`)를 함께 받음
 */
export async function getReportDetail(id: string, signal?: AbortSignal): Promise<ReportDetail> {
  const detail = await fetchServerDetail(id, signal);
  const [history, pendingRelatedCount] = await Promise.all([
    requestData(
      `v1/admin/reports/${encodeURIComponent(String(detail.reportNo))}/history`,
      reportHistorySchema,
      'adminReportHistory',
      signal ? { signal } : undefined,
    ),
    fetchPendingRelatedCount(detail, autoCloseOf(detail), signal),
  ]);
  const reports = newestFirst(history.reports, (entry) => entry.reportedAt).map(toEntry);
  return toDetail(detail, reports, pendingRelatedCount);
}

// 「조치」 탭 처리 결과 필터(생성 타입 query `result`)
const RESULT_TO_SERVER: Record<
  Exclude<ReportsParams['result'], 'all'>,
  'HIDDEN' | 'DELETED' | 'SUSPENDED' | 'AUTO'
> = {
  hidden: 'HIDDEN',
  deleted: 'DELETED',
  suspended: 'SUSPENDED',
  auto: 'AUTO',
};

const ACTION_TO_SERVER = {
  hide: 'HIDE',
  delete: 'DELETE',
  dismiss: 'DISMISS',
  suspend: 'SUSPEND',
} as const;

/**
 * 신고 처리(`POST /api/v1/admin/reports/{reportNo}/actions`, 9.3.5·9.3.9·9.3.12). 이용 정지는 SUSPEND + 기간(필수, 정지 대상은 서버가 정함, 2026-12-03 백엔드 확인)
 * 보는 사이 작성자가 지우거나 탈퇴해 409가 오면 상세를 다시 받아 사유를 찾아 `AutoClosedError`로 바꿈(9.3.3 예외). 사유가 없으면 원래 오류
 */
export async function processReport(id: string, input: ProcessReportInput): Promise<void> {
  const body: Schemas['AdminReportActionRequest'] = { action: ACTION_TO_SERVER[input.action] };
  const memo = input.memo.trim();
  if (memo !== '') body.memo = memo;
  if (input.action === 'suspend') body.period = periodToServer(input.period);
  try {
    await requestData(
      `v1/admin/reports/${encodeURIComponent(id)}/actions`,
      emptySchema,
      'adminReportAction',
      { method: 'post', json: body },
    );
  } catch (error) {
    if (!isAlreadyHandled(error)) throw error;
    // 사유를 찾으려고 다시 받다가 실패하면 원래 409를 그대로 알림
    const detail = await fetchServerDetail(id).catch(() => null);
    const autoClosed = detail ? autoCloseOf(detail) : null;
    if (autoClosed) throw new AutoClosedError(autoClosed);
    throw error;
  }
}

/** 숨김 해제(`POST /api/v1/admin/reports/{reportNo}/unhide`, 9.3.5 로직 3). 신고 상태는 그대로 */
export async function unhideReport(id: string): Promise<void> {
  await requestData(
    `v1/admin/reports/${encodeURIComponent(id)}/unhide`,
    emptySchema,
    'adminReportUnhide',
    { method: 'post' },
  );
}
