const RELOADED_AT = 'bunch:chunk-reload-at';
// 이 시간 안에 같은 오류가 다시 나면 새로고침하지 않음(배포 문제가 아닌데 계속 새로고침하지 않게)
const RELOAD_WINDOW_MS = 30_000;
const CHUNK_MESSAGE =
  /Loading (CSS )?chunk|Failed to fetch dynamically imported module|Importing a module script failed/i;

/** 배포 뒤 옛 배포의 화면 조각(JS·CSS)을 받지 못한 오류인지 */
export const isChunkLoadError = (error: unknown) =>
  error instanceof Error && (error.name === 'ChunkLoadError' || CHUNK_MESSAGE.test(error.message));

/** 최근에 새로고침한 적이 없으면 지금 시각을 남기고 true(저장소를 못 쓰면 반복을 막을 수 없어 false) */
export const claimChunkReload = (now = Date.now()) => {
  try {
    const last = Number(sessionStorage.getItem(RELOADED_AT));
    if (last && now - last < RELOAD_WINDOW_MS) return false;
    sessionStorage.setItem(RELOADED_AT, String(now));
    return true;
  } catch {
    return false;
  }
};

/** 문서를 새로 받음(테스트에서 바꿔 끼우려고 함수로 둠) */
export const reloadPage = () => window.location.reload();

/** 문서를 새로 받으며 이동(오류가 난 화면의 상태를 남기지 않게) */
export const goTo = (path: string) => window.location.assign(path);
