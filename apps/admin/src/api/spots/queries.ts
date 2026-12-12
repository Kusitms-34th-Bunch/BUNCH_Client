import {
  keepPreviousData,
  queryOptions,
  skipToken,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { TEMPORARY_ERROR } from '@/lib/messages';
import type { SpotInput, SpotsParams } from './types';
import { getSpotDetail, getSpots, registerSpot, saveSpotDraft, stopSpot, updateSpot } from './api';
import { spotsKeys } from './keys';

// 검색 확인으로 받은 목록의 즉시 재조회 방지
const LIST_STALE_MS = 5_000;

export const spotsQueryOptions = (params: SpotsParams) =>
  queryOptions({
    meta: { errorMessage: TEMPORARY_ERROR },
    queryKey: spotsKeys.list(params),
    queryFn: ({ signal }) => getSpots(params, signal),
    staleTime: LIST_STALE_MS,
    // 조건을 바꾸는 동안 이전 목록을 두고 표 높이 유지
    placeholderData: keepPreviousData,
  });

export const spotDetailQueryOptions = (id: string | null) =>
  queryOptions({
    meta: { errorMessage: TEMPORARY_ERROR },
    queryKey: spotsKeys.detail(id ?? ''),
    queryFn: id === null ? skipToken : ({ signal }) => getSpotDetail(id, signal),
  });

/** 검색 결과가 있는지 확인(없으면 URL 유지). 서버가 선택한 탭 안에서만 검색 */
export const useSpotSearchCheck = () => {
  const queryClient = useQueryClient();
  return async (params: SpotsParams) => {
    const result = await queryClient.fetchQuery({ ...spotsQueryOptions(params), retry: false });
    return result.total > 0;
  };
};

/** 노출 중지(기능명세 9.4.14). 이미 종료된 스팟처럼 실패도 화면이 낡았을 수 있어 항상 재조회 */
export const useStopSpotMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => stopSpot(id),
    meta: { errorMessage: TEMPORARY_ERROR },
    onSettled: () => queryClient.invalidateQueries({ queryKey: spotsKeys.all }),
  });
};

// 저장 응답은 ID만 써서 목록·상세(변경 이력·성과)를 항상 재조회
// 다시 받기는 기다리지 않음(저장 응답으로 처리 끝). 폼은 처음 받은 값으로 한 번만 채워 다시 받은 상세가 입력값을 덮지 않음
const useSaveSettled = () => {
  const queryClient = useQueryClient();
  return {
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: spotsKeys.all });
    },
  };
};

// 등록·수정 뒤 돌아간 목록·다시 연 상세가 저장 전 값을 잠깐 보이지 않고 새로 받게(목록은 Skeleton) 캐시를 지움
const useSaveAndLeave = () => {
  const queryClient = useQueryClient();
  return {
    onSuccess: (id: string) => {
      queryClient.removeQueries({ queryKey: spotsKeys.lists() });
      queryClient.removeQueries({ queryKey: spotsKeys.detail(id) });
    },
    ...useSaveSettled(),
  };
};

/** 임시 저장(기능명세 9.4.11). 받은 ID로 다시 저장하면 같은 임시 저장을 수정 */
export const useSaveSpotDraftMutation = () =>
  useMutation({
    mutationFn: ({ input, draftId }: { input: SpotInput; draftId: string | null }) =>
      saveSpotDraft(input, draftId),
    meta: { errorMessage: TEMPORARY_ERROR },
    ...useSaveSettled(),
  });

/** 등록(기능명세 9.4.12). 이어서 작성한 임시 저장이면 그 ID를 넘김 */
export const useRegisterSpotMutation = () =>
  useMutation({
    mutationFn: ({ input, draftId }: { input: SpotInput; draftId: string | null }) =>
      registerSpot(input, draftId),
    meta: { errorMessage: TEMPORARY_ERROR },
    ...useSaveAndLeave(),
  });

/** 수정(기능명세 9.4.13 상세 동작 3) */
export const useUpdateSpotMutation = () =>
  useMutation({
    mutationFn: ({ id, input }: { id: string; input: SpotInput }) => updateSpot(id, input),
    meta: { errorMessage: TEMPORARY_ERROR },
    ...useSaveAndLeave(),
  });
