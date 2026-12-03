import { useEffect, useEffectEvent, useState } from 'react';

/**
 * 주소로 넘어온 진입값(예: 열 상세 ID)을 한 번 처리하고 주소에서 지움(열린 Drawer는 URL에 쓰지 않음)
 * 지운 뒤에는 같은 값의 다음 진입도 다시 처리
 */
export function useSearchEntry(
  entry: string | undefined,
  onEnter: (_entry: string) => void,
  clearEntry: () => void,
) {
  const [handled, setHandled] = useState<string | undefined>(undefined);
  if (!entry && handled !== undefined) setHandled(undefined);
  if (entry && entry !== handled) {
    setHandled(entry);
    onEnter(entry);
  }

  const clear = useEffectEvent(clearEntry);
  useEffect(() => {
    if (entry) clear();
  }, [entry]);
}
