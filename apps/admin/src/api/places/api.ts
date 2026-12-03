import type { Place } from './types';
import { requestData } from '../http';
import { placeSearchSchema } from './schemas';

// BFF·서버 검색어 한도
const MAX_QUERY_LENGTH = 50;

/** 기능명세 9.4.8. 결과는 카카오 키워드 검색 순서 그대로 */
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
