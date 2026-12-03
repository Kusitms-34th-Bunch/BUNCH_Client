import {
  keepPreviousData,
  queryOptions,
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import {
  getPendingReportCount,
  getReportDetail,
  getReports,
  processReport,
  unhideReport,
} from '@/api/reports/api';
import { AutoClosedError, type ProcessReportInput, type ReportsParams } from '@/api/reports/types';
import { REPORT_STATUSES } from '@/api/types';
import { AUTO_CLOSED_TEXT, TEMPORARY_ERROR } from '@/lib/messages';
import { suspensionKeys } from '../suspensions/keys';
import { reportsKeys } from './keys';

// 검색 확인으로 받은 목록을 바로 다시 받지 않게 잠깐 새것으로 봄
const LIST_STALE_MS = 5_000;

export const reportsQueryOptions = (params: ReportsParams) =>
  queryOptions({
    meta: { errorMessage: TEMPORARY_ERROR },
    queryKey: reportsKeys.list(params),
    queryFn: ({ signal }) => getReports(params, signal),
    staleTime: LIST_STALE_MS,
    // 조건을 바꾸는 동안 이전 목록을 두고 표 높이 유지
    placeholderData: keepPreviousData,
  });

/** 사이드바 「신고 조회 및 처리」 옆 「접수」 건수 */
export const pendingReportCountQueryOptions = () =>
  queryOptions({
    queryKey: reportsKeys.pendingCount(),
    queryFn: ({ signal }) => getPendingReportCount(signal),
  });

/**
 * 검색 결과가 모든 탭 중 하나라도 있는지 확인(없으면 URL 유지)
 * 탭 건수는 검색어를 반영하지 않아, 지금 탭에 없을 때만 나머지 탭을 1건씩 확인
 */
export const useReportSearchCheck = () => {
  const queryClient = useQueryClient();
  const hasResult = async (params: ReportsParams) =>
    (await queryClient.fetchQuery({ ...reportsQueryOptions(params), retry: false })).total > 0;
  return async (params: ReportsParams) => {
    if (await hasResult(params)) return true;
    const others = REPORT_STATUSES.filter((status) => status !== params.tab).map((tab) =>
      hasResult({ ...params, tab, result: 'all', page: 1, size: 1 }),
    );
    // 못 찾았는데 실패한 요청이 있으면 판단 불가라 실패 처리
    const settled = await Promise.allSettled(others);
    if (settled.some((item) => item.status === 'fulfilled' && item.value)) return true;
    const failed = settled.find((item) => item.status === 'rejected');
    if (failed) throw failed.reason;
    return false;
  };
};

/**
 * 서버가 조회 때 「접수」를 「검토 중」으로 바꾸는 부수 효과가 있음(9.3.1 로직 3)
 * 실제로 연 상세(`useReportDetail`)에서만 사용, prefetch·창 포커스 재조회 금지
 */
export const reportDetailQueryOptions = (id: string | null) =>
  queryOptions({
    meta: { errorMessage: TEMPORARY_ERROR },
    queryKey: reportsKeys.detail(id ?? ''),
    queryFn: id === null ? skipToken : ({ signal }) => getReportDetail(id, signal),
    staleTime: 5_000,
    refetchOnWindowFocus: false,
  });

/**
 * 이용 정지는 같은 번치·작성자의 다른 신고도 「조치」로 바꿔 details 전체 무효화
 * 처리 결과가 회원・번치 관리의 목록·받은 신고에도 반영되어 정지 대상도 무효화
 */
const useInvalidateReports = () => {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: reportsKeys.lists() }),
      queryClient.invalidateQueries({ queryKey: reportsKeys.pendingCount() }),
      queryClient.invalidateQueries({ queryKey: reportsKeys.details() }),
      queryClient.invalidateQueries({ queryKey: suspensionKeys.all }),
    ]);
};

/** 상세 조회 응답이 끊기거나 실패해도 서버의 「검토 중」 변경이 목록에 반영되게 닫을 때 재조회 */
export const useRefreshReportLists = () => {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: reportsKeys.lists() });
    void queryClient.invalidateQueries({ queryKey: reportsKeys.pendingCount() });
  };
};

/**
 * 신고 상세(기능명세 9.3.4·9.3.8·9.3.11). 조회가 서버 상태를 바꿔(9.3.1 로직 3) Drawer가 열렸을 때만 조회
 * 열고 처음 받은 결과(실패 포함, 닫은 뒤 도착 포함)에서만 목록·사이드바 건수 재조회
 * 처리 뒤 재조회는 처리 mutation이 목록까지 맡아 여기서 다시 받지 않음
 */
export const useReportDetail = (id: string | null, open: boolean) => {
  const queryClient = useQueryClient();
  const query = useQuery({ ...reportDetailQueryOptions(id), enabled: open });
  const latest = Math.max(query.dataUpdatedAt, query.errorUpdatedAt);
  // 연 상세마다 기준 시각과 재조회 여부. 닫은 뒤 도착한 응답도 반영하려고 닫아도 유지
  const sessionRef = useRef<{ id: string; baseline: number; refreshed: boolean } | null>(null);
  const wasOpenRef = useRef(false);
  useEffect(() => {
    const opening = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (id === null) {
      sessionRef.current = null;
      return;
    }
    const session = sessionRef.current;
    // 새로 열면 새 기준. 같은 상세의 앞 응답을 아직 기다리는 중이면 그 세션을 이어 감
    const waitingSame = session?.id === id && !session.refreshed;
    if (open && (opening || session?.id !== id) && !waitingSame) {
      sessionRef.current = { id, baseline: latest, refreshed: false };
      return;
    }
    if (!session || session.id !== id || session.refreshed || latest <= session.baseline) return;
    session.refreshed = true;
    void queryClient.invalidateQueries({ queryKey: reportsKeys.lists() });
    void queryClient.invalidateQueries({ queryKey: reportsKeys.pendingCount() });
  }, [open, id, latest, queryClient]);
  return query;
};

/** 자동 조치·이미 처리된 신고처럼 실패도 화면이 낡았을 수 있어 성공·실패 모두 재조회 */
export const useProcessReportMutation = () => {
  const invalidate = useInvalidateReports();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: ProcessReportInput }) =>
      processReport(id, input),
    meta: {
      errorMessage: (error) =>
        error instanceof AutoClosedError ? AUTO_CLOSED_TEXT[error.reason] : TEMPORARY_ERROR,
    },
    onSettled: () => invalidate(),
  });
};

/** 숨김 해제(기능명세 9.3.5 로직 3) */
export const useUnhideReportMutation = () => {
  const invalidate = useInvalidateReports();
  return useMutation({
    mutationFn: (id: string) => unhideReport(id),
    meta: { errorMessage: TEMPORARY_ERROR },
    onSettled: () => invalidate(),
  });
};
