// 테스트 가짜 서버(src/test/fakes) 공통 부품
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

/** 정지 종료일: 시작일을 1일째로 셀 때 N일째 23:59(기능명세 9.2.8 로직 1) */
export const suspensionEndDate = (start: Date, days: number) => {
  const end = new Date(start);
  end.setDate(end.getDate() + days - 1);
  end.setHours(23, 59, 0, 0);
  return end;
};
