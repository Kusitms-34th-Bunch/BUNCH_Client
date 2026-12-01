import { useLayoutEffect, useState, type RefObject } from 'react';

// 1440×900 렌더 측정값(Figma 회원 표 8273:147324와 같은 규격)
/** 표 행 높이와 행 사이 간격 */
const ROW_HEIGHT = 49;
const ROW_GAP = 12;
/** 표 맨 위에서 첫 행까지: 머리줄 45 + 머리줄 아래 8 + 본문 위 여백 4 */
const ABOVE_FIRST_ROW = 57;
/** 마지막 행 아래에서 화면 끝까지: 본문·표 아래 여백 4+12+테두리 1, 페이지 번호 위 24·높이 25, 본문 아래 여백 32 */
const BELOW_LAST_ROW = 98;

/** 남은 높이에 들어가는 행 수(최소 `min`) */
export const rowsThatFit = (available: number, min: number) =>
  Math.max(min, Math.floor((available + ROW_GAP) / (ROW_HEIGHT + ROW_GAP)));

/**
 * 표가 페이지 번호까지 스크롤 없이 한 화면에 들어가는 행 수(members.spec.md 「한 페이지 행 수」)
 * 표를 감싼 요소의 위치와 창 높이로 계산, 창 크기가 바뀔 때만 다시 계산(검색 오류 문구처럼 위쪽 내용이 잠깐 늘어도 행 수 유지)
 * 처음 재기 전에는 null
 */
export function useFittingRowCount(tableRef: RefObject<HTMLElement | null>, min: number) {
  const [count, setCount] = useState<number | null>(null);

  useLayoutEffect(() => {
    const measure = () => {
      const table = tableRef.current;
      if (!table) return;
      const firstRowTop = table.getBoundingClientRect().top + window.scrollY + ABOVE_FIRST_ROW;
      setCount(rowsThatFit(window.innerHeight - firstRowTop - BELOW_LAST_ROW, min));
    };
    measure();
    let frame = 0;
    const onResize = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', onResize);
    };
  }, [tableRef, min]);

  return count;
}
