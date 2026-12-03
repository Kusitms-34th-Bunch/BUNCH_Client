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

// 검색 확인으로 받은 목록의 즉시 재조회 방지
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
    // 정지 이력이 없는 번치는 404(신고 상세 누적 신고에서 오면 Drawer가 신고 내역만 보임)
    meta: { errorMessage: TEMPORARY_ERROR, quietNotFound: true },
    queryKey: suspensionKeys.bunchDetail(id ?? ''),
    queryFn: id === null ? skipToken : ({ signal }) => getBunchDetail(id, signal),
  });

/** 받은 신고 내역(기능명세 9.2.5·9.2.9). 서버 필터링, 커서로 50건씩 */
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
    // 필터를 바꾸는 동안 이전 목록 유지(화면이 isPlaceholderData로 이어 받기를 멈춤)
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
 * 신고 상세의 「정지 중」 표시도 바뀌어 함께 무효화. 신고 상태는 그대로라 신고 목록은 제외
 * 이미 해제·만료로 화면이 낡았을 수 있어 실패해도 재조회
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
