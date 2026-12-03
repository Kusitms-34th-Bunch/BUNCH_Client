// 장소 검색 요청 함수(React·TanStack Query와 무관). 카카오 키는 서버에만 있어 어드민 BFF(`/api/places/search`)가 대신 부름
import type { Place } from './types';
import { requestData } from '../http';
import { placeSearchSchema } from './schemas';

// BFF 검색어 한도(서버 검색어 한도와 같은 50자)
const MAX_QUERY_LENGTH = 50;

/** 장소명으로 검색(기능명세 9.4.8). 결과는 카카오 키워드 검색 순서 그대로 */
export async function searchPlaces(query: string, signal?: AbortSignal): Promise<Place[]> {
  const data = await requestData('places/search', placeSearchSchema, 'placeSearch', {
    searchParams: { q: query.trim().slice(0, MAX_QUERY_LENGTH) },
    ...(signal ? { signal } : {}),
  });
  return data.places.map((place) => ({
    provider: place.provider,
    id: place.externalId,
    name: place.name,
    category: place.category ?? undefined,
    address: place.address,
  }));
}
