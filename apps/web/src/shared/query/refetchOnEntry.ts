import type { QueryState } from '@tanstack/react-query';

// 받는 중 경계(useSuspense…)가 방금 받은 값을 붙자마자 다시 받지 않는 시간(TanStack Query의 Suspense 최소 staleTime과 같은 값)
const JUST_FETCHED_MS = 1000;
/**
 * 들어올 때마다 다시 받음(미리 받아 둔 값은 바로 보임). 경계가 방금 받은 값은 다시 받지 않되, 그 사이 무효화됐으면 받음
 * 실패도 isInvalidated를 켜므로 성공 상태의 무효화만 봄(이어 받기 실패 뒤 다시 구독할 때 목록 전체를 다시 받지 않게)
 */
export const refetchOnEntry = ({
  state,
}: {
  state: Pick<QueryState, 'dataUpdatedAt' | 'isInvalidated' | 'status'>;
}) =>
  (state.isInvalidated && state.status === 'success') ||
  Date.now() - state.dataUpdatedAt > JUST_FETCHED_MS
    ? ('always' as const)
    : false;
