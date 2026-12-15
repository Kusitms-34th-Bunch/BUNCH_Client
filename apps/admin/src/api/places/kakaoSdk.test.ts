import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Search = (
  _keyword: string,
  _callback: (_docs: unknown, _status: 'OK' | 'ZERO_RESULT' | null) => void,
) => void;

const keywordSearch = vi.fn<Search>();
let scripts: HTMLScriptElement[] = [];

// SDK 로딩 상태가 모듈에 남아 테스트마다 새로 불러옴
const load = async () => {
  vi.resetModules();
  return (await import('./kakaoSdk')).searchKakaoPlaces;
};

const finishScript = (ready = true) => {
  window.kakao = {
    maps: {
      load: (onReady) => {
        if (ready) onReady();
      },
      services: {
        Places: class {
          keywordSearch = keywordSearch;
        },
      },
    },
  };
  scripts.at(-1)?.dispatchEvent(new Event('load'));
};

beforeEach(() => {
  scripts = [];
  // 실제로 받지 않게 붙인 script만 기록
  vi.spyOn(document.head, 'append').mockImplementation((node) => {
    scripts.push(node as HTMLScriptElement);
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  keywordSearch.mockReset();
  delete window.kakao;
});

describe('searchKakaoPlaces', () => {
  it('SDK를 한 번만 받고 검색 결과를 돌려준다', async () => {
    const search = await load();
    keywordSearch.mockImplementation((keyword, callback) => callback([keyword], 'OK'));
    const first = search('플로디');
    finishScript();
    await expect(first).resolves.toEqual(['플로디']);
    await expect(search('공방')).resolves.toEqual(['공방']);
    expect(scripts).toHaveLength(1);
    expect(scripts[0]?.src).toContain('appkey=test-key');
  });

  it('SDK를 받는 동안 온 검색은 같은 SDK를 기다려 각자 결과를 받는다', async () => {
    const search = await load();
    keywordSearch.mockImplementation((keyword, callback) => callback([keyword], 'OK'));
    const both = Promise.all([search('플로디'), search('공방')]);
    finishScript();
    await expect(both).resolves.toEqual([['플로디'], ['공방']]);
    expect(scripts).toHaveLength(1);
  });

  it('시간 초과로 포기한 script가 늦게 도착해도 새로 받는 SDK를 건드리지 않는다', async () => {
    vi.useFakeTimers();
    const search = await load();
    const stuck = expect(search('플로디')).rejects.toThrow('로딩 시간 초과');
    await vi.advanceTimersByTimeAsync(8_000);
    await stuck;

    keywordSearch.mockImplementation((_keyword, callback) => callback([], 'OK'));
    const retried = search('플로디');
    finishScript();
    await expect(retried).resolves.toEqual([]);
    const { maps } = window.kakao ?? {};
    if (!maps) throw new Error('SDK가 준비되지 않았습니다.');
    const prepare = vi.spyOn(maps, 'load');
    scripts[0]?.dispatchEvent(new Event('load'));
    expect(prepare).not.toHaveBeenCalled();
  });

  it('결과 없음은 빈 목록, 오류는 예외', async () => {
    const search = await load();
    keywordSearch.mockImplementationOnce((_keyword, callback) => callback([], 'ZERO_RESULT'));
    const empty = search('없는 곳');
    finishScript();
    await expect(empty).resolves.toEqual([]);
    keywordSearch.mockImplementationOnce((_keyword, callback) => callback('ERROR', null));
    await expect(search('오류')).rejects.toThrow();
  });

  it('SDK를 받지 못하면 실패하고 다음 검색에서 다시 받는다', async () => {
    const search = await load();
    const failed = search('플로디');
    scripts[0]?.dispatchEvent(new Event('error'));
    await expect(failed).rejects.toThrow();
    keywordSearch.mockImplementation((_keyword, callback) => callback([], 'OK'));
    const retried = search('플로디');
    expect(scripts).toHaveLength(2);
    finishScript();
    await expect(retried).resolves.toEqual([]);
  });

  it('실패를 정리하다 예외가 나도 다음 검색에서 다시 받는다', async () => {
    const search = await load();
    const failed = search('플로디');
    // 지울 수 없는 전역 등으로 정리 도중 예외가 나는 경우
    const [first] = scripts;
    if (!first) throw new Error('script가 붙지 않았습니다.');
    first.remove = () => {
      throw new TypeError('정리 실패');
    };
    first.dispatchEvent(new Event('error'));
    await expect(failed).rejects.toThrow();
    keywordSearch.mockImplementation((_keyword, callback) => callback([], 'OK'));
    const retried = search('플로디');
    expect(scripts).toHaveLength(2);
    finishScript();
    await expect(retried).resolves.toEqual([]);
  });

  it('SDK를 받는 동안 취소된 검색은 카카오를 부르지 않는다', async () => {
    const search = await load();
    const controller = new AbortController();
    const canceled = search('플', controller.signal);
    controller.abort();
    finishScript();
    await expect(canceled).rejects.toThrow();
    expect(keywordSearch).not.toHaveBeenCalled();
  });

  it('SDK 준비 콜백이 오지 않으면 시간 초과로 실패하고 다음 검색에서 다시 받는다', async () => {
    vi.useFakeTimers();
    const search = await load();
    const stuck = expect(search('플로디')).rejects.toThrow('로딩 시간 초과');
    finishScript(false);
    await vi.advanceTimersByTimeAsync(8_000);
    await stuck;
    expect(window.kakao).toBeUndefined();

    keywordSearch.mockImplementation((_keyword, callback) => callback([], 'OK'));
    const retried = search('플로디');
    expect(scripts).toHaveLength(2);
    finishScript();
    await expect(retried).resolves.toEqual([]);
  });

  it('검색 콜백이 오지 않으면 시간 초과로 실패한다', async () => {
    vi.useFakeTimers();
    const search = await load();
    const pending = search('플로디');
    const assertion = expect(pending).rejects.toThrow('검색 시간 초과');
    finishScript();
    await vi.advanceTimersByTimeAsync(8_000);
    await assertion;
    // SDK는 이미 받았으므로 다시 받지 않음
    expect(window.kakao).toBeDefined();
  });

  it('키가 없으면 SDK를 받지 않고 실패한다', async () => {
    vi.stubEnv('VITE_KAKAO_JS_KEY', '');
    const search = await load();
    await expect(search('플로디')).rejects.toThrow('VITE_KAKAO_JS_KEY');
    expect(scripts).toHaveLength(0);
  });
});
