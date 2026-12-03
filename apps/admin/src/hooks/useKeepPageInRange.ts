import { useEffect, useEffectEvent, useRef } from 'react';

/** 한 페이지 행 수가 바뀔 때 보던 첫 행이 든 페이지 */
export const pageForRows = (page: number, previousRows: number, nextRows: number) =>
  Math.floor(((page - 1) * previousRows) / nextRows) + 1;

type Options = {
  /** 재기 전이면 null */
  rowsPerPage: number | null;
  page: number;
  /** 이전 조건 목록을 보여 주는 동안은 undefined */
  pageCount: number | undefined;
  replacePage: (_page: number) => void;
};

/** 행 수가 바뀌면 보던 첫 행이 든 페이지로, 범위를 넘는 페이지는 마지막 페이지로 보정 */
export function useKeepPageInRange({ rowsPerPage, page, pageCount, replacePage }: Options) {
  const replace = useEffectEvent(replacePage);

  const previousRowsRef = useRef(rowsPerPage);
  useEffect(() => {
    const previous = previousRowsRef.current;
    previousRowsRef.current = rowsPerPage;
    if (previous === null || rowsPerPage === null || previous === rowsPerPage) return;
    const next = pageForRows(page, previous, rowsPerPage);
    if (next !== page) replace(next);
  }, [rowsPerPage, page]);

  useEffect(() => {
    if (pageCount === undefined || page <= pageCount) return;
    replace(pageCount);
  }, [pageCount, page]);
}
