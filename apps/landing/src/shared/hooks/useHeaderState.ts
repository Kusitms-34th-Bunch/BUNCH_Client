import { useEffect, useState } from 'react';

const TOP_AREA_PX = 8;
const TOGGLE_DISTANCE_PX = 12;

/** `top`은 페이지 맨 위, `hidden`은 내리는 중, `scrolled`는 중간에서 다시 올렸을 때 */
export type HeaderState = 'top' | 'hidden' | 'scrolled';

/** 방향이 바뀐 뒤 12px 넘게 움직여야 숨기거나 다시 표시 */
export function useHeaderState() {
  const [state, setState] = useState<HeaderState>('top');

  useEffect(() => {
    let lastY = 0;
    let traveled = 0;

    const handleScroll = () => {
      // iOS에서 맨 아래를 넘겼다가 튕겨 돌아오는 움직임은 올린 것으로 세지 않음
      const maxY = document.documentElement.scrollHeight - window.innerHeight;
      const y = Math.min(window.scrollY, maxY);
      const delta = y - lastY;
      lastY = y;
      if (delta === 0) return;

      if (y < TOP_AREA_PX) {
        traveled = 0;
        setState('top');
        return;
      }

      const hasTurned = Math.sign(delta) !== Math.sign(traveled);
      traveled = hasTurned ? delta : traveled + delta;
      if (Math.abs(traveled) > TOGGLE_DISTANCE_PX) setState(traveled > 0 ? 'hidden' : 'scrolled');
    };

    // 새로고침으로 중간에서 시작하면 내려온 것과 같게 처리
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return state;
}
