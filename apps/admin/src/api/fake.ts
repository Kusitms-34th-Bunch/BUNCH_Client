// TODO(API 연결 전 임시, #661): 가짜 요청 공통 부품. API가 나오면 이 파일과 함께 지움
export const FAKE_DELAY_MS = 400;

/** 조회는 signal로 끊을 수 있게(실제 요청과 같은 시그니처) */
export const wait = (signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const abort = () => reject(new DOMException('요청 취소', 'AbortError'));
    if (signal?.aborted) {
      abort();
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, FAKE_DELAY_MS);
    const onAbort = () => {
      clearTimeout(timer);
      abort();
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });

/** 페이지 자르기 */
export const paginate = <T>(rows: T[], page: number, size: number) => ({
  items: rows.slice((page - 1) * size, page * size),
  total: rows.length,
  pageCount: Math.max(1, Math.ceil(rows.length / size)),
});
