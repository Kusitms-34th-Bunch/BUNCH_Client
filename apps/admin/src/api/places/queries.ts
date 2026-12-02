import { queryOptions, skipToken } from '@tanstack/react-query';
import { TEMPORARY_ERROR } from '@/lib/messages';
import { searchPlaces } from './api';
import { placesKeys } from './keys';

// 같은 검색어를 다시 칠 때 바로 보여 주게 잠깐 새것으로 봄(장소 정보는 자주 바뀌지 않음)
const SEARCH_STALE_MS = 60_000;

/** 장소 검색(기능명세 9.4.8). 검색어가 비면 요청하지 않음 */
export const placeSearchQueryOptions = (query: string) =>
  queryOptions({
    meta: { errorMessage: TEMPORARY_ERROR },
    queryKey: placesKeys.search(query),
    queryFn: query === '' ? skipToken : ({ signal }) => searchPlaces(query, signal),
    staleTime: SEARCH_STALE_MS,
  });
