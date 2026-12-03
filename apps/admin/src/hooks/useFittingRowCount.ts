import { useLayoutEffect, useState, type RefObject } from 'react';

// 1440×900 렌더 측정값(Figma 회원 표 8273:147324와 같은 규격)
/** 글자 행(Table.Row text) 높이와 행 사이 간격. 썸네일 행(media, 48px 썸네일)은 60 */
const TEXT_ROW_HEIGHT = 49;
export const MEDIA_ROW_HEIGHT = 60;
const ROW_GAP = 12;
/** 표 맨 위에서 첫 행까지: 머리줄 45 + 머리줄 아래 8 + 본문 위 여백 4 */
const ABOVE_FIRST_ROW = 57;
/** 마지막 행 아래에서 화면 끝까지: 본문·표 아래 여백 4+12+테두리 1, 페이지 번호 위 24·높이 25, 본문 아래 여백 32 */
const BELOW_LAST_ROW = 98;
/** 창 크기를 끄는 동안 행 수가 바뀔 때마다 요청하지 않게 멈춘 뒤 한 번만 계산 */
const RESIZE_SETTLE_MS = 150;

export const rowsThatFit = (available: number, min: number, rowHeight = TEXT_ROW_HEIGHT) =>
  Math.max(min, Math.floor((available + ROW_GAP) / (rowHeight + ROW_GAP)));

/**
 * 표가 페이지 번호까지 스크롤 없이 들어가는 행 수(members.spec.md 「목록」). 처음 재기 전에는 null
 * 창 크기 변경·웹폰트 로드 때만 재계산(위쪽 내용이 잠깐 늘어도 행 수 유지)
 */
export function useFittingRowCount(
  tableRef: RefObject<HTMLElement | null>,
  min: number,
  rowHeight = TEXT_ROW_HEIGHT,
) {
  const [count, setCount] = useState<number | null>(null);

  useLayoutEffect(() => {
    const measure = () => {
      const table = tableRef.current;
      if (!table) return;
      const firstRowTop = table.getBoundingClientRect().top + window.scrollY + ABOVE_FIRST_ROW;
      setCount(rowsThatFit(window.innerHeight - firstRowTop - BELOW_LAST_ROW, min, rowHeight));
    };
    measure();
    let active = true;
    void document.fonts?.ready.then(() => {
      if (active) measure();
    });
    let timer = 0;
    const onResize = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(measure, RESIZE_SETTLE_MS);
    };
    window.addEventListener('resize', onResize);
    return () => {
      active = false;
      window.clearTimeout(timer);
      window.removeEventListener('resize', onResize);
    };
  }, [tableRef, min, rowHeight]);

  return count;
}
