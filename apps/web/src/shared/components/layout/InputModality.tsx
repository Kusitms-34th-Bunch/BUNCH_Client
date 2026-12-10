'use client';

import { useEffect } from 'react';

const ATTR = 'data-input';
// 초점을 옮기거나 창을 닫는 키만 키보드 사용으로 봄(화면 키보드의 글자·Enter로는 테두리가 다시 보이지 않게)
// Escape는 터치로 연 메뉴를 키보드로 닫아 트리거로 돌아온 초점이 보이게(iOS 화면 키보드에는 없음)
const isNavigationKey = (key: string) =>
  key === 'Tab' || key.startsWith('Arrow') || key === 'Home' || key === 'End' || key === 'Escape';

/**
 * 마지막 입력이 터치·마우스면 문서에 `data-input="pointer"`를 달아 코드로 옮긴 초점의 테두리를 감춤(globals.css)
 * 메뉴·시트·화면 이동 때 옮기는 초점(VoiceOver용)은 그대로 두고, Tab·방향키·Escape를 누르면 바로 다시 보임
 */
export function InputModality() {
  useEffect(() => {
    const root = document.documentElement;
    const onPointer = () => root.setAttribute(ATTR, 'pointer');
    const onKey = (event: KeyboardEvent) => {
      if (isNavigationKey(event.key)) root.removeAttribute(ATTR);
    };
    // 첫 터치 전(앱 시작 직후 코드 초점)에도 터치 기기면 감춤
    if (window.matchMedia('(pointer: coarse)').matches) onPointer();
    document.addEventListener('pointerdown', onPointer, true);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onPointer, true);
      document.removeEventListener('keydown', onKey, true);
      root.removeAttribute(ATTR);
    };
  }, []);
  return null;
}
