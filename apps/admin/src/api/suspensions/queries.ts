import {
  infiniteQueryOptions,
  keepPreviousData,
  queryOptions,
  skipToken,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import type { BunchesParams, MembersParams } from '@/api/suspensions/types';
import type { ReceivedReportsFilter, SuspensionStatus } from '@/api/types';
import {
  getBunchDetail,
  getBunchReports,
  getBunches,
  getMemberReports,
  removeBunchSuspension,
  getMemberDetail,
  getMembers,
  removeSuspension,
  getSuspensionCounts,
} from '@/api/suspensions/api';
import { TEMPORARY_ERROR } from '@/lib/messages';
import { reportsKeys } from '../reports/keys';
import { suspensionKeys } from './keys';

// 검색 확인으로 받은 목록을 바로 다시 받지 않게 잠깐 새것으로 봄(해제 뒤에는 invalidate가 바로 다시 받음)
const LIST_STALE_MS = 5_000;

export const suspensionCountsQueryOptions = (status: SuspensionStatus) =>
  queryOptions({
    meta: { errorMessage: TEMPORARY_ERROR },
    queryKey: suspensionKeys.counts(status),
    queryFn: ({ signal }) => getSuspensionCounts(status, signal),
    placeholderData: keepPreviousData,
  });

export const membersQueryOptions = (params: MembersParams) =>
  queryOptions({
    meta: { errorMessage: TEMPORARY_ERROR },
    queryKey: suspensionKeys.memberList(params),
    queryFn: ({ signal }) => getMembers(params, signal),
    staleTime: LIST_STALE_MS,
    // 조건을 바꾸는 동안 이전 목록을 두고 표 높이 유지
    placeholderData: keepPreviousData,
  });

export const bunchesQueryOptions = (params: BunchesParams) =>
  queryOptions({
    meta: { errorMessage: TEMPORARY_ERROR },
    queryKey: suspensionKeys.bunchList(params),
    queryFn: ({ signal }) => getBunches(params, signal),
    staleTime: LIST_STALE_MS,
    placeholderData: keepPreviousData,
  });

export const memberDetailQueryOptions = (id: string | null) =>
  queryOptions({
    meta: { errorMessage: TEMPORARY_ERROR },
    queryKey: suspensionKeys.memberDetail(id ?? ''),
    queryFn: id === null ? skipToken : ({ signal }) => getMemberDetail(id, signal),
  });

export const bunchDetailQueryOptions = (id: string | null) =>
  queryOptions({
    meta: { errorMessage: TEMPORARY_ERROR },
    queryKey: suspensionKeys.bunchDetail(id ?? ''),
    queryFn: id === null ? skipToken : ({ signal }) => getBunchDetail(id, signal),
  });

/**
 * 받은 신고 내역(기능명세 9.2.5·9.2.9). 서버가 처리 상태·신고 사유로 거르고 커서로 50건씩 줌(끝까지 내리면 이어 받음)
 * 상세에서 「신고 목록 보기」로 신고 내역 화면이 열릴 때(마운트) 받음
 */
export const receivedReportsQueryOptions = (
  subject: 'members' | 'bunches',
  id: string,
  filter: ReceivedReportsFilter,
) =>
  infiniteQueryOptions({
    meta: { errorMessage: TEMPORARY_ERROR },
    queryKey:
      subject === 'members'
        ? suspensionKeys.memberReports(id, filter)
        : suspensionKeys.bunchReports(id, filter),
    queryFn: ({ pageParam, signal }) =>
      subject === 'members'
        ? getMemberReports(id, filter, pageParam, signal)
        : getBunchReports(id, filter, pageParam, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    // 필터를 바꾸는 동안 이전 목록을 두고 높이 유지
    placeholderData: keepPreviousData,
  });

/** 검색어로 결과가 있는지 먼저 확인(결과가 없으면 URL을 바꾸지 않음) */
export const useSuspensionSearchCheck = () => {
  const queryClient = useQueryClient();
  return {
    members: async (params: MembersParams) =>
      (await queryClient.fetchQuery({ ...membersQueryOptions(params), retry: false })).total > 0,
    bunches: async (params: BunchesParams) =>
      (await queryClient.fetchQuery({ ...bunchesQueryOptions(params), retry: false })).total > 0,
  };
};

/**
 * 정지 해제 뒤 다시 받을 범위: 그 대상(회원 또는 번치)의 목록·상세 전체, 탭 건수,
 * 신고 상세(작성자·번치 「정지 중」 표시와 이용 정지 카드). 해제는 신고 상태를 바꾸지 않아 신고 목록·건수는 그대로
 * 실패해도 다시 받음(이미 해제됐거나 기간이 끝나 화면이 낡았을 수 있음, data-layer 「완료 시 성공·실패 무관 갱신」)
 */
const useInvalidateAfterUnsuspend = (scope: readonly unknown[]) => {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: scope }),
      queryClient.invalidateQueries({ queryKey: suspensionKeys.countsAll() }),
      queryClient.invalidateQueries({ queryKey: reportsKeys.details() }),
    ]);
};

/** 회원 이용 정지 해제(기능명세 9.2.6) */
export const useUnsuspendMemberMutation = () => {
  const invalidate = useInvalidateAfterUnsuspend(suspensionKeys.members());
  return useMutation({
    mutationFn: (id: string) => removeSuspension(id),
    meta: { errorMessage: TEMPORARY_ERROR },
    onSettled: () => invalidate(),
  });
};

/** 번치 이용 정지 해제(기능명세 9.2.10) */
export const useUnsuspendBunchMutation = () => {
  const invalidate = useInvalidateAfterUnsuspend(suspensionKeys.bunches());
  return useMutation({
    mutationFn: (id: string) => removeBunchSuspension(id),
    meta: { errorMessage: TEMPORARY_ERROR },
    onSettled: () => invalidate(),
  });
};
