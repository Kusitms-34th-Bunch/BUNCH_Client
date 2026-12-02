import { useEffect, useState } from 'react';

/**
 * 패널 자리가 나타나고 사라지는 상태: 보이는 동안은 지금 내용, 없어지면 마지막 내용을 `leaveMs` 동안 남김
 * `key`는 내용이 바뀔 때만 달라지는 값(렌더마다 새 배열·객체여도 값으로 비교). 없으면 패널 없음
 */
export function usePanelPresence<T>(key: string | null, view: T | null, leaveMs: number) {
  const [snapshot, setSnapshot] = useState<{ key: string; view: T } | null>(null);
  if (key !== null && view !== null && snapshot?.key !== key) setSnapshot({ key, view });
  const leaving = key === null && snapshot !== null;
  // 사라지는 모션이 끝나면 패널 자리를 지움
  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(() => setSnapshot(null), leaveMs);
    return () => window.clearTimeout(timer);
  }, [leaving, leaveMs]);
  const shown = key !== null ? view : (snapshot?.view ?? null);
  const visible = shown !== null;

  // 패널 자리가 나타난 뒤인지(처음 나타날 때 자리와 안쪽 내용이 함께 흐려져 두 번 흐려지지 않게)
  const [entered, setEntered] = useState(false);
  if (!visible && entered) setEntered(false);
  useEffect(() => {
    if (!visible || entered) return;
    const frame = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(frame);
  }, [visible, entered]);

  return { view: shown, leaving, entered };
}
