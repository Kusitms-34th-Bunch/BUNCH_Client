import { queryOptions, skipToken } from '@tanstack/react-query';
import { TEMPORARY_ERROR } from '@/lib/messages';
import { searchPlaces } from './api';
import { placesKeys } from './keys';

// 같은 검색어를 다시 칠 때 바로 보여 주게 잠깐 새것으로 봄(장소 정보는 자주 바뀌지 않음)
const SEARCH_STALE_MS = 60_000;

/**
 * 장소 검색(기능명세 9.4.8). 검색어가 비면 요청하지 않음
 * 다시 보내지 않음: 입력할 때마다 새로 찾고, 실패를 되풀이하면 그때마다 백엔드 확인·카카오 호출이 늘어남
 */
export const placeSearchQueryOptions = (query: string) =>
  queryOptions({
    meta: { errorMessage: TEMPORARY_ERROR },
    queryKey: placesKeys.search(query),
    queryFn: query === '' ? skipToken : ({ signal }) => searchPlaces(query, signal),
    staleTime: SEARCH_STALE_MS,
    retry: false,
  });
