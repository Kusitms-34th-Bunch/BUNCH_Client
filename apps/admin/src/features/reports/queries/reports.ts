import { toast } from '@app/design-system';
import {
  keepPreviousData,
  queryOptions,
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useEffect } from 'react';
import {
  AutoClosedError,
  getPendingReportCount,
  getReportDetail,
  getReports,
  processReport,
  unhideReport,
  type AutoClose,
  type ProcessReportInput,
  type ReportsParams,
} from '@/api/reports';
import { TEMPORARY_ERROR } from '@/lib/messages';
import { reportsKeys } from './keys';

// 검색 확인으로 받은 목록을 바로 다시 받지 않게 잠깐 새것으로 봄
const LIST_STALE_MS = 5_000;

export const reportsQueryOptions = (params: ReportsParams) =>
  queryOptions({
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

/** 검색어로 결과가 있는지 먼저 확인(결과가 없으면 URL을 바꾸지 않음). 판단은 모든 탭 합계 기준 */
export const useReportSearchCheck = () => {
  const queryClient = useQueryClient();
  return async (params: ReportsParams) => {
    const result = await queryClient.fetchQuery(reportsQueryOptions(params));
    return Object.values(result.tabCounts).some((count) => count > 0);
  };
};

/**
 * 신고 상세 조회. 서버가 조회할 때 「접수」를 「검토 중」으로 바꾼다고 가정해(9.3.1 로직 3) 부수 효과가 있는 조회
 * 관리자가 실제로 연 상세(`useReportDetail`)에서만 쓰고 prefetch·hover 미리 받기에 쓰지 않음. 창 포커스로도 다시 받지 않음
 * API가 나오면 명시적 열람 처리 요청이 있는지 확인(reports.spec.md 「API 계약」)
 */
export const reportDetailQueryOptions = (id: string | null) =>
  queryOptions({
    queryKey: reportsKeys.detail(id ?? ''),
    queryFn: id === null ? skipToken : ({ signal }) => getReportDetail(id, signal),
    staleTime: 5_000,
    refetchOnWindowFocus: false,
  });

/**
 * 처리·숨김 해제 뒤 목록·탭 건수·사이드바 건수와 상세 전체를 다시 받음
 * 이용 정지는 같은 번치·작성자의 다른 신고도 함께 「조치」로 바꾸므로 그 상세 캐시도 낡지 않게 details 전체
 */
const useInvalidateReports = () => {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: reportsKeys.lists() }),
      queryClient.invalidateQueries({ queryKey: reportsKeys.pendingCount() }),
      queryClient.invalidateQueries({ queryKey: reportsKeys.details() }),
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
 * 신고 상세(기능명세 9.3.4·9.3.8·9.3.11). 처음 열면 서버가 「접수」를 「검토 중」으로 바꾸므로(9.3.1 로직 3)
 * 받을 때마다 목록·사이드바 건수만 다시 받게 함
 */
export const useReportDetail = (id: string | null) => {
  const queryClient = useQueryClient();
  const query = useQuery(reportDetailQueryOptions(id));
  // 응답을 받았을 때뿐 아니라 실패로 끝났을 때도(서버는 이미 바꿨을 수 있음)
  const { dataUpdatedAt, errorUpdatedAt } = query;
  useEffect(() => {
    if (dataUpdatedAt === 0 && errorUpdatedAt === 0) return;
    void queryClient.invalidateQueries({ queryKey: reportsKeys.lists() });
    void queryClient.invalidateQueries({ queryKey: reportsKeys.pendingCount() });
  }, [dataUpdatedAt, errorUpdatedAt, queryClient]);
  return query;
};

const AUTO_CLOSED_TEXT: Record<AutoClose, string> = {
  author_deleted: '작성자가 삭제해 자동으로 조치 처리됐어요.',
  author_withdrawn: '작성자가 탈퇴해 자동으로 조치 처리됐어요.',
  bunch_deleted: '번치가 삭제돼 자동으로 조치 처리됐어요.',
};

/**
 * 신고 처리(숨김·삭제·기각·이용 정지). 성공·자동 조치 모두 목록과 상세를 다시 받음
 * 보는 사이 자동 조치됐으면 처리하지 않고 안내 토스트(기능명세 9.3.3 예외), 그 밖의 실패는 공통 오류 토스트
 */
export const useProcessReportMutation = () => {
  const invalidate = useInvalidateReports();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: ProcessReportInput }) =>
      processReport(id, input),
    onSuccess: () => invalidate(),
    onError: (error) => {
      // 자동 조치는 요청 함수가 서버 응답(코드)을 AutoClosedError로 바꿔 줌(src/api/reports.ts)
      if (error instanceof AutoClosedError) {
        toast(AUTO_CLOSED_TEXT[error.reason]);
        return invalidate();
      }
      // 실패해도 다시 받음(이미 처리된 신고처럼 화면이 낡았을 수 있음, data-layer 「완료 시 성공·실패 무관 갱신」)
      toast(TEMPORARY_ERROR);
      return invalidate();
    },
  });
};

/** 숨김 해제(기능명세 9.3.5 로직 3) */
export const useUnhideReportMutation = () => {
  const invalidate = useInvalidateReports();
  return useMutation({
    mutationFn: (id: string) => unhideReport(id),
    onSuccess: () => invalidate(),
    onError: () => {
      toast(TEMPORARY_ERROR);
      return invalidate();
    },
  });
};
