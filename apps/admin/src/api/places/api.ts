import { parseOrThrow } from '@app/api-core';
import type { Place } from './types';
import { searchKakaoPlaces } from './kakaoSdk';
import { kakaoPlacesSchema } from './schemas';

// 서버 검색어 한도와 같게
const MAX_QUERY_LENGTH = 50;

/** 기능명세 9.4.8. 결과는 카카오 키워드 검색 순서 그대로 */
export async function searchPlaces(query: string, signal?: AbortSignal): Promise<Place[]> {
  const documents = await searchKakaoPlaces(query.trim().slice(0, MAX_QUERY_LENGTH), signal);
  return (
    parseOrThrow(kakaoPlacesSchema, documents, 'placeSearch')
      .map((item) => ({
        provider: 'kakao',
        id: item.id,
        name: item.place_name,
        // 마지막 단계만(예: 「문화,예술 > 공방」 → 「공방」)
        category: item.category_name.split('>').pop()?.trim() || undefined,
        address: item.road_address_name || item.address_name,
      }))
      // id·이름·주소가 없으면 저장할 수 없어 제외
      .filter((place) => place.id && place.name && place.address)
  );
}
