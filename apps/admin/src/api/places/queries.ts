import { queryOptions, skipToken } from '@tanstack/react-query';
import { TEMPORARY_ERROR } from '@/lib/messages';
import { searchPlaces } from './api';
import { placesKeys } from './keys';

// 장소 정보는 자주 바뀌지 않아 같은 검색어 재입력 때 캐시 사용
const SEARCH_STALE_MS = 60_000;

/** 장소 검색(기능명세 9.4.8). 재시도마다 백엔드 확인·카카오 호출이 늘어 재시도 없음 */
export const placeSearchQueryOptions = (query: string) =>
  queryOptions({
    meta: { errorMessage: TEMPORARY_ERROR },
    queryKey: placesKeys.search(query),
    queryFn: query === '' ? skipToken : ({ signal }) => searchPlaces(query, signal),
    staleTime: SEARCH_STALE_MS,
    retry: false,
  });
