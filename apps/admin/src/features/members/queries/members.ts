import { toast } from '@app/design-system';
import {
  keepPreviousData,
  queryOptions,
  skipToken,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { createSuspension, getMemberDetail, getMembers, removeSuspension } from '@/api/members';
import { TEMPORARY_ERROR } from '@/lib/messages';
import type { MembersParams, SuspendInput } from '../model';
import { membersKeys } from './keys';

// 검색 확인으로 받은 목록을 바로 다시 받지 않게 잠깐 새것으로 봄(정지·해제 뒤에는 invalidate가 바로 다시 받음)
const LIST_STALE_MS = 5_000;

export const membersQueryOptions = (params: MembersParams) =>
  queryOptions({
    queryKey: membersKeys.list(params),
    queryFn: ({ signal }) => getMembers(params, signal),
    staleTime: LIST_STALE_MS,
    // 조건을 바꾸는 동안 이전 목록을 두고 표 높이 유지
    placeholderData: keepPreviousData,
  });

export const memberDetailQueryOptions = (id: string | null) =>
  queryOptions({
    queryKey: membersKeys.detail(id ?? ''),
    queryFn: id === null ? skipToken : ({ signal }) => getMemberDetail(id, signal),
  });

/** 검색어로 결과가 있는지 먼저 확인(결과가 없으면 URL을 바꾸지 않음, 9.2.2) */
export const useMemberSearchCheck = () => {
  const queryClient = useQueryClient();
  return async (params: MembersParams) => {
    const result = await queryClient.fetchQuery(membersQueryOptions(params));
    return Object.values(result.tabCounts).some((count) => count > 0);
  };
};

const useInvalidateMember = () => {
  const queryClient = useQueryClient();
  // 정지 상태가 바뀌면 목록 전체(탭 건수 포함)와 그 회원 상세만 다시 받음
  return (id: string) =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: membersKeys.lists() }),
      queryClient.invalidateQueries({ queryKey: membersKeys.detail(id) }),
    ]);
};

/** 이용 정지. 성공하면 목록·상세 갱신, 실패하면 오류 토스트(9.2.10) */
export const useSuspendMemberMutation = () => {
  const invalidate = useInvalidateMember();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: SuspendInput }) => createSuspension(id, input),
    onSuccess: (_data, { id }) => invalidate(id),
    onError: () => toast(TEMPORARY_ERROR),
  });
};

/** 이용 정지 해제. 성공하면 목록·상세 갱신, 실패하면 오류 토스트(9.2.12) */
export const useUnsuspendMemberMutation = () => {
  const invalidate = useInvalidateMember();
  return useMutation({
    mutationFn: (id: string) => removeSuspension(id),
    onSuccess: (_data, id) => invalidate(id),
    onError: () => toast(TEMPORARY_ERROR),
  });
};
