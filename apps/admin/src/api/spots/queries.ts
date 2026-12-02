import {
  keepPreviousData,
  queryOptions,
  skipToken,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { TEMPORARY_ERROR } from '@/lib/messages';
import type { SpotInput, SpotsParams } from './types';
import {
  getSpotDetail,
  getSpots,
  registerSpot,
  saveSpotDraft,
  stopSpot,
  updateSpot,
  uploadSpotPhoto,
} from './api';
import { spotsKeys } from './keys';

// 검색 확인으로 받은 목록을 바로 다시 받지 않게 잠깐 새것으로 봄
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

/** 검색어로 결과가 있는지 먼저 확인(결과가 없으면 URL을 바꾸지 않음). 판단은 모든 탭 합계 기준 */
export const useSpotSearchCheck = () => {
  const queryClient = useQueryClient();
  return async (params: SpotsParams) => {
    const result = await queryClient.fetchQuery({ ...spotsQueryOptions(params), retry: false });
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

/** 대표 사진 올리기(기능명세 9.4.6 예외: 실패하면 공통 안내) */
export const useUploadSpotPhotoMutation = () =>
  useMutation({
    mutationFn: (file: File) => uploadSpotPhoto(file),
    meta: { errorMessage: TEMPORARY_ERROR },
  });

/**
 * 임시 저장(기능명세 9.4.11). 받은 ID로 다시 저장하면 같은 임시 저장을 고침
 * 목록의 「임시 저장」 탭에 보이게 성공·실패 모두 목록을 다시 받음
 */
export const useSaveSpotDraftMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ input, draftId }: { input: SpotInput; draftId: string | null }) =>
      saveSpotDraft(input, draftId),
    meta: { errorMessage: TEMPORARY_ERROR },
    onSettled: () => queryClient.invalidateQueries({ queryKey: spotsKeys.all }),
  });
};

/** 등록(기능명세 9.4.12). 이어서 작성한 임시 저장이면 그 ID를 넘김 */
export const useRegisterSpotMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ input, draftId }: { input: SpotInput; draftId: string | null }) =>
      registerSpot(input, draftId),
    meta: { errorMessage: TEMPORARY_ERROR },
    onSettled: () => queryClient.invalidateQueries({ queryKey: spotsKeys.all }),
  });
};

/** 수정(기능명세 9.4.13 상세 동작 3). 목록과 상세(변경 이력)를 다시 받음 */
export const useUpdateSpotMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: SpotInput }) => updateSpot(id, input),
    meta: { errorMessage: TEMPORARY_ERROR },
    onSettled: () => queryClient.invalidateQueries({ queryKey: spotsKeys.all }),
  });
};
