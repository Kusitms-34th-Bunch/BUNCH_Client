// 카카오 로컬 키워드 검색(기능명세 9.4.8). BFF만 부르고 키는 서버 환경 변수에만 둠
// web의 `kakaoPlaces.ts`와 같은 카카오 API·결과 모양

const KAKAO_KEYWORD_URL = 'https://dapi.kakao.com/v2/local/search/keyword.json';
const KAKAO_TIMEOUT_MS = 5000;
// 카카오 키워드 검색 한 번의 최대 건수
const RESULT_SIZE = 15;

/** 백엔드 스팟 장소와 같은 모양 */
type KakaoPlace = {
  provider: 'kakao';
  externalId: string;
  name: string;
  category: string | null;
  address: string;
};

/** 카카오 오류·응답 모양 불일치(BFF가 502로 변환) */
export class PlaceSearchFailedError extends Error {}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

// id·이름·주소가 없는 결과는 고를 수 없어 제외
const toPlace = (doc: unknown): KakaoPlace | null => {
  if (!isRecord(doc)) return null;
  const externalId = text(doc.id);
  const name = text(doc.place_name);
  const address = text(doc.road_address_name) || text(doc.address_name);
  if (!externalId || !name || !address) return null;
  // 카테고리는 마지막 단계만(예: 「문화,예술 > 공방」 → 「공방」)
  const category = text(doc.category_name).split('>').pop()?.trim() || null;
  return { provider: 'kakao', externalId, name, category, address };
};

/** 화면이 요청을 취소하면 카카오 호출도 중단 */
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
