import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { pageForRows, useKeepPageInRange } from './useKeepPageInRange';

describe('pageForRows', () => {
  it('행 수가 바뀌어도 보던 첫 행이 든 페이지를 고른다', () => {
    // 10행씩 3페이지(21번째 행부터) → 7행씩이면 21번째 행은 3페이지
    expect(pageForRows(3, 10, 7)).toBe(3);
    // 7행씩 4페이지(22번째 행부터) → 10행씩이면 3페이지
    expect(pageForRows(4, 7, 10)).toBe(3);
    expect(pageForRows(1, 7, 10)).toBe(1);
  });
});

describe('useKeepPageInRange', () => {
  it('행 수가 바뀌면 보던 위치의 페이지로 바꾼다', () => {
    const replacePage = vi.fn();
    const { rerender } = renderHook((props) => useKeepPageInRange(props), {
      initialProps: { rowsPerPage: 7, page: 4, pageCount: 5, replacePage },
    });
    expect(replacePage).not.toHaveBeenCalled();
    rerender({ rowsPerPage: 10, page: 4, pageCount: 5, replacePage });
    expect(replacePage).toHaveBeenCalledWith(3);
  });

  it('처음 잰 행 수로는 바꾸지 않는다', () => {
    const replacePage = vi.fn();
    const { rerender } = renderHook((props) => useKeepPageInRange(props), {
      initialProps: {
        rowsPerPage: null as number | null,
        page: 2,
        pageCount: undefined,
        replacePage,
      },
    });
    rerender({ rowsPerPage: 8, page: 2, pageCount: undefined, replacePage });
    expect(replacePage).not.toHaveBeenCalled();
  });

  it('범위를 넘는 페이지는 마지막 페이지로, 페이지 수를 모르면 그대로 둔다', () => {
    const replacePage = vi.fn();
    const { rerender } = renderHook((props) => useKeepPageInRange(props), {
      initialProps: {
        rowsPerPage: 8,
        page: 9,
        pageCount: undefined as number | undefined,
        replacePage,
      },
    });
    expect(replacePage).not.toHaveBeenCalled();
    rerender({ rowsPerPage: 8, page: 9, pageCount: 4, replacePage });
    expect(replacePage).toHaveBeenCalledWith(4);
  });
});
