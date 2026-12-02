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
 * 검색어로 결과가 있는지 먼저 확인(결과가 없으면 URL을 바꾸지 않음). 판단은 모든 탭 기준(회원 화면과 같음)
 * 탭 건수는 검색어를 반영하지 않고 목록 API는 상태 하나씩만 세므로, 지금 탭에 없을 때만 나머지 탭을 1건씩 확인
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
    // 결과가 있는 탭을 하나라도 찾으면 그걸로 충분. 못 찾았는데 실패한 요청이 있으면 알 수 없으므로 실패로(공통 오류 안내)
    const settled = await Promise.allSettled(others);
    if (settled.some((item) => item.status === 'fulfilled' && item.value)) return true;
    const failed = settled.find((item) => item.status === 'rejected');
    if (failed) throw failed.reason;
    return false;
  };
};

/**
 * 신고 상세 조회. 서버가 조회할 때 「접수」를 「검토 중」으로 바꾸는(9.3.1 로직 3, 별도 열람 처리 요청 없음) 부수 효과가 있는 조회
 * 관리자가 실제로 연 상세(`useReportDetail`)에서만 쓰고 prefetch·hover 미리 받기에 쓰지 않음. 창 포커스로도 다시 받지 않음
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
 * 처리·숨김 해제 뒤 목록·탭 건수·사이드바 건수와 상세 전체를 다시 받음
 * 이용 정지는 같은 번치·작성자의 다른 신고도 함께 「조치」로 바꾸므로 그 상세 캐시도 낡지 않게 details 전체
 * 정지 대상(회원・번치 관리)도 다시 받음: 이용 정지는 목록·탭 건수를, 처리 결과는 상세의 받은 신고·신고 내역을 바꿈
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

/**
 * 상세를 닫을 때 목록·사이드바 건수를 다시 받음
 * 상세 조회가 서버에서 「검토 중」으로 바꾼 뒤 응답이 끊기거나(빨리 닫음) 실패해도 목록이 낡지 않게
 */
export const useRefreshReportLists = () => {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: reportsKeys.lists() });
    void queryClient.invalidateQueries({ queryKey: reportsKeys.pendingCount() });
  };
};

/**
 * 신고 상세(기능명세 9.3.4·9.3.8·9.3.11). 서버가 상세 조회 때 「접수」를 「검토 중」으로 바꾸므로(9.3.1 로직 3)
 * - Drawer가 열려 있을 때만 받음: 닫힌 상세가 다른 무효화로 다시 받아져 서버 상태가 바뀌지 않게
 * - 열고 나서 처음 받은 결과(응답이든 실패든, 서버는 이미 바꿨을 수 있음)에서만 목록·사이드바 건수를 다시 받음.
 *   응답이 Drawer를 닫은 뒤에 와도 받음.
 *   처리 뒤 상세를 다시 받는 것은 처리 mutation이 목록까지 함께 다시 받으므로 여기서 또 받지 않음
 */
export const useReportDetail = (id: string | null, open: boolean) => {
  const queryClient = useQueryClient();
  const query = useQuery({ ...reportDetailQueryOptions(id), enabled: open });
  const latest = Math.max(query.dataUpdatedAt, query.errorUpdatedAt);
  // 연 상세마다 기준 시각(열 때 이미 있던 결과)과 목록을 다시 받았는지
  // 닫아도 비우지 않음: 응답이 닫은 뒤에 와도(서버는 이미 바꿨음) 그때 목록을 다시 받게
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

/**
 * 신고 처리(숨김·삭제·기각·이용 정지). 성공·실패 모두 다시 받음
 * 실패해도 받는 이유: 자동 조치(AutoClosedError)나 이미 처리된 신고처럼 화면이 낡았을 수 있음(data-layer 「완료 시 성공·실패 무관 갱신」)
 * 실패 안내는 공통 처리(`meta.errorMessage`): 자동 조치면 그 사유, 그 밖에는 공통 오류
 * 실패 뒤 화면 상태(확인창 닫기 등)만 화면이 mutate의 onError에서 정함
 */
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

/** 숨김 해제(기능명세 9.3.5 로직 3). 성공·실패 모두 다시 받음 */
export const useUnhideReportMutation = () => {
  const invalidate = useInvalidateReports();
  return useMutation({
    mutationFn: (id: string) => unhideReport(id),
    meta: { errorMessage: TEMPORARY_ERROR },
    onSettled: () => invalidate(),
  });
};
