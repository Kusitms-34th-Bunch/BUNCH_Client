// 카카오 지도 JavaScript SDK의 장소 검색. 키는 공개 값이고 카카오 디벨로퍼에 등록한 도메인에서만 동작(결정 041-admin-direct-api)

const SDK_URL = 'https://dapi.kakao.com/v2/maps/sdk.js';
// SDK 콜백이 오지 않으면 받는 중 표시가 끝나지 않아 직접 끊음
const TIMEOUT_MS = 8_000;

// 실패하면 status 없이 첫 인자로 'ERROR'가 옴(2026-12-14 services.js 확인)
type SearchStatus = 'OK' | 'ZERO_RESULT' | null;

type KakaoMaps = {
  load: (_onReady: () => void) => void;
  services: {
    Places: new () => {
      keywordSearch: (
        _keyword: string,
        _callback: (_documents: unknown, _status: SearchStatus) => void,
      ) => void;
    };
  };
};

declare global {
  interface Window {
    kakao?: { maps: KakaoMaps };
    /** 카카오 SDK가 함께 만드는 옛 이름 */
    daum?: unknown;
  }
}

const withTimeout = async <T>(promise: Promise<T>, message: string): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), TIMEOUT_MS);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
};

let sdk: Promise<KakaoMaps> | undefined;

const loadSdk = (): Promise<KakaoMaps> => {
  if (sdk) return sdk;
  const script = document.createElement('script');
  const listeners = new AbortController();
  const loading = new Promise<KakaoMaps>((resolve, reject) => {
    const key = import.meta.env.VITE_KAKAO_JS_KEY;
    if (!key) throw new Error('VITE_KAKAO_JS_KEY가 없습니다.');
    script.src = `${SDK_URL}?${new URLSearchParams({ appkey: key, libraries: 'services', autoload: 'false' })}`;
    const onLoad = () => {
      const maps = window.kakao?.maps;
      if (maps) maps.load(() => resolve(maps));
      else reject(new Error('카카오 SDK를 읽지 못했습니다.'));
    };
    const onError = () => reject(new Error('카카오 SDK를 받지 못했습니다.'));
    script.addEventListener('load', onLoad, { signal: listeners.signal });
    script.addEventListener('error', onError, { signal: listeners.signal });
    document.head.append(script);
  });
  sdk = withTimeout(loading, '카카오 SDK 로딩 시간 초과').catch((error: unknown) => {
    // 다음 검색에서 처음부터 다시 받게 함. 아래 정리가 실패해도 다시 받을 수 있게 먼저 비움
    sdk = undefined;
    // 포기한 script가 늦게 도착해도 새로 받는 SDK를 건드리지 않게 함
    listeners.abort();
    script.remove();
    // 로딩 상태가 전역에 남아 함께 지움
    delete window.kakao;
    delete window.daum;
    throw error;
  });
  return sdk;
};

/** 키워드 검색 결과(카카오 원본). 결과 없음은 빈 배열, 실패·시간 초과는 예외 */
export const searchKakaoPlaces = async (keyword: string, signal?: AbortSignal) => {
  const maps = await loadSdk();
  // SDK를 받는 동안 검색어가 바뀌었으면 호출량을 쓰지 않음(보낸 검색은 취소할 수 없음)
  signal?.throwIfAborted();
  const searching = new Promise<unknown>((resolve, reject) => {
    new maps.services.Places().keywordSearch(keyword, (documents, status) => {
      if (status === 'OK') resolve(documents);
      else if (status === 'ZERO_RESULT') resolve([]);
      else reject(new Error('카카오 장소 검색 실패'));
    });
  });
  return withTimeout(searching, '카카오 장소 검색 시간 초과');
};
