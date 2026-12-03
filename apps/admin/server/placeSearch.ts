// 카카오 로컬 키워드 검색(번치 스팟 장소 검색, 기능명세 9.4.8). BFF(`bff.ts`)만 부르고, 키는 서버 환경 변수에만 둠
// web의 위치 검색(`apps/web/src/app/api/places/search/kakaoPlaces.ts`)과 같은 카카오 API·같은 결과 모양(provider·externalId·name·address)

const KAKAO_KEYWORD_URL = 'https://dapi.kakao.com/v2/local/search/keyword.json';
// 카카오가 응답하지 않을 때 검색이 오래 멈추지 않게
const KAKAO_TIMEOUT_MS = 5000;
// 카카오 키워드 검색 한 번에 받을 수 있는 최대 건수
const RESULT_SIZE = 15;

/** 검색 결과 한 곳(백엔드 스팟 장소 provider·externalId·name·address와 같은 모양) */
export type KakaoPlace = {
  provider: 'kakao';
  externalId: string;
  name: string;
  category: string | null;
  address: string;
};

/** 카카오가 오류를 돌려주거나 응답 모양이 다름(BFF가 502로 바꿈) */
export class PlaceSearchFailedError extends Error {}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

// 쓰는 필드만 골라 검사(그 밖의 필드는 버림). id·이름·주소가 없는 결과는 고를 수 없어 뺌
const toPlace = (doc: unknown): KakaoPlace | null => {
  if (!isRecord(doc)) return null;
  const externalId = text(doc.id);
  const name = text(doc.place_name);
  // 도로명 주소가 있으면 그것을, 없으면 지번 주소
  const address = text(doc.road_address_name) || text(doc.address_name);
  if (!externalId || !name || !address) return null;
  // 카테고리는 마지막 단계만(예: 「문화,예술 > 공방」 → 「공방」)
  const category = text(doc.category_name).split('>').pop()?.trim() || null;
  return { provider: 'kakao', externalId, name, category, address };
};

/** 키워드로 장소를 찾음. 화면이 다음 글자를 입력해 요청을 취소하면 카카오 호출도 함께 끊음 */
export const searchKakaoPlaces = async (
  query: string,
  apiKey: string,
  signal?: AbortSignal,
): Promise<KakaoPlace[]> => {
  const url = new URL(KAKAO_KEYWORD_URL);
  url.searchParams.set('query', query);
  url.searchParams.set('size', String(RESULT_SIZE));
  const timeout = AbortSignal.timeout(KAKAO_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { authorization: `KakaoAK ${apiKey}` },
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      // 키가 다른 주소로 따라가지 않게 리다이렉트는 실패로 봄
      redirect: 'error',
    });
  } catch {
    throw new PlaceSearchFailedError('kakao unreachable');
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    throw new PlaceSearchFailedError(`kakao ${response.status}`);
  }
  const body: unknown = await response.json().catch(() => null);
  if (!isRecord(body) || !Array.isArray(body.documents)) {
    throw new PlaceSearchFailedError('kakao schema');
  }
  return body.documents.map(toPlace).filter((place) => place !== null);
};
