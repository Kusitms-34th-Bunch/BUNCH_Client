import { useEffect, useRef, useState } from 'react';

/**
 * 고른 장소를 스크린 리더에 알릴 글자: 고른 직후 넣고, 다시 입력·Esc·「변경」이면 비움
 * `format`이 없거나 빈 글자를 돌려주면 낭독하지 않음
 */
export function useSelectedNotice(format: ((_name: string) => string) | undefined) {
  const [notice, setNotice] = useState('');
  const timerRef = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  // 대기 중인 알림도 취소해 직전 선택이 다시 들어가지 않게
  const clear = () => {
    window.clearTimeout(timerRef.current);
    setNotice('');
  };
  // 같은 장소를 다시 골라도 낭독되게 비운 뒤 다음 틱에 넣음
  const announce = (name: string) => {
    setNotice('');
    const text = format?.(name);
    if (!text) return;
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setNotice(text), 0);
  };

  return { notice, announce, clear };
}
