import { useEffect, useEffectEvent, useRef } from 'react';

// 끝 표시가 보이기 조금 전에 미리 받음
const LOOKAHEAD = '0px 0px 200px 0px';

/**
 * 목록 끝 표시(돌려준 ref를 단 요소)가 보이면 다음 묶음을 받음. enabled가 false면 멈춤
 * 받는 중에는 다시 부르지 않음(같은 요청 반복 방지)
 */
export function useLoadMoreOnScroll({
  enabled,
  loading,
  loadMore,
}: {
  enabled: boolean;
  loading: boolean;
  loadMore: () => void;
}) {
  const endRef = useRef<HTMLDivElement>(null);
  const load = useEffectEvent(loadMore);

  useEffect(() => {
    const end = endRef.current;
    if (!end || !enabled) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting) && !loading) load();
      },
      { rootMargin: LOOKAHEAD },
    );
    observer.observe(end);
    return () => observer.disconnect();
  }, [enabled, loading]);

  return endRef;
}
