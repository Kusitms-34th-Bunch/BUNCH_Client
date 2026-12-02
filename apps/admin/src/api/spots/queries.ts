import {
  keepPreviousData,
  queryOptions,
  skipToken,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { TEMPORARY_ERROR } from '@/lib/messages';
import type { SpotsParams } from './types';
import { getSpotDetail, getSpots, stopSpot } from './api';
import { spotsKeys } from './keys';

// 검색 확인으로 받은 목록을 바로 다시 받지 않게 잠깐 새것으로 봄
const LIST_STALE_MS = 5_000;

export const spotsQueryOptions = (params: SpotsParams) =>
  queryOptions({
    queryKey: spotsKeys.list(params),
    queryFn: ({ signal }) => getSpots(params, signal),
    staleTime: LIST_STALE_MS,
    // 조건을 바꾸는 동안 이전 목록을 두고 표 높이 유지
    placeholderData: keepPreviousData,
  });

export const spotDetailQueryOptions = (id: string | null) =>
  queryOptions({
    queryKey: spotsKeys.detail(id ?? ''),
    queryFn: id === null ? skipToken : ({ signal }) => getSpotDetail(id, signal),
  });

/** 검색어로 결과가 있는지 먼저 확인(결과가 없으면 URL을 바꾸지 않음). 판단은 모든 탭 합계 기준 */
export const useSpotSearchCheck = () => {
  const queryClient = useQueryClient();
  return async (params: SpotsParams) => {
    const result = await queryClient.fetchQuery(spotsQueryOptions(params));
    return result.tabCounts.all > 0;
  };
};

/**
 * 노출 중지(기능명세 9.4.14). 성공·실패 모두 목록과 상세를 다시 받음
 * (실패해도 이미 종료된 스팟처럼 화면이 낡았을 수 있음, data-layer 「완료 시 성공·실패 무관 갱신」)
 */
export const useStopSpotMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => stopSpot(id),
    meta: { errorMessage: TEMPORARY_ERROR },
    onSettled: () => queryClient.invalidateQueries({ queryKey: spotsKeys.all }),
  });
};
