'use client';

import { type RefObject, useEffect } from 'react';

// 화면 전환이 끝나길 기다리는 최대 시간(멈춘 전환·남은 표식에도 초점은 줌)
const FOCUS_WAIT_MS = 1000;

/**
 * 터치 기기에서 화면에 들어오면 첫 `input`(파일 선택 제외)에 초점(키보드가 바로 올라옴, #568·#678). 화면 전환이 끝난 뒤(도중에 키보드가 올라오면 흔들림)
 * 키보드 사용자는 제목에서 시작(RouteFocus), 그사이 다른 곳을 건드렸으면(초점이 제목·문서 밖) 그대로 둠
 */
export function useFocusFirstInputOnEnter(containerRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!window.matchMedia?.('(pointer: coarse)').matches) return;
    const startedAt = performance.now();
    let frame = 0;
    const focusFirst = () => {
      if (
        document.querySelector('[data-page-leaving]') !== null &&
        performance.now() - startedAt < FOCUS_WAIT_MS
      ) {
        frame = requestAnimationFrame(focusFirst);
        return;
      }
      const active = document.activeElement;
      if (active && active !== document.body && active.tagName !== 'H1') return;
      const input = containerRef.current?.querySelector<HTMLInputElement>(
        'input:not([type="file"])',
      );
      // 받아 둔 값 화면은 받는 동안 잠김: 새 값 화면이 다시 그려질 때 그 화면이 초점을 줌
      if (!input || input.disabled || input.closest('fieldset[disabled]')) return;
      input.focus({ preventScroll: true });
      input.setSelectionRange(input.value.length, input.value.length);
    };
    frame = requestAnimationFrame(focusFirst);
    return () => cancelAnimationFrame(frame);
  }, [containerRef]);
}
