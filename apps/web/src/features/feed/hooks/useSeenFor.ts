import { useCallback, useEffect, useRef } from 'react';
import { usePreservedCallback } from 'react-simplikit';

/** 노출로 셀 보임 비율(카드의 절반 이상) */
export const SEEN_RATIO = 0.5;
/**
 * 노출로 셀 보임 시간. 광고 업계 기준(50%·1초)보다 짧게 둬 빠르게 넘기다 잠깐 멈칫한 카드도 셈
 * 순식간에 지나간 카드는 실제로 봤다고 보기 어려워 뺌(2026-12-03 사용자 결정, #730)
 */
export const SEEN_MS = 500;

/**
 * 요소가 `SEEN_RATIO` 이상 `SEEN_MS` 넘게 이어서 보이면 `onSeen`을 한 번 부름(그 뒤로는 관찰을 멈춤)
 * 그 전에 화면 밖으로 나가면 시간을 다시 잼. 앱·탭이 배경이면 세지 않고, 돌아왔을 때 그대로 보이면 다시 잼
 * 관찰할 수 없는 환경에서는 부르지 않음(보였는지 모름)
 */
export function useSeenFor<T extends HTMLElement>(onSeen: () => void, enabled = true) {
  const seen = useRef(false);
  // 마지막 알림 기준으로 절반 이상 보이는 중인지(배경에서 돌아올 때 다시 재는 데 씀)
  const visible = useRef(false);
  const observer = useRef<IntersectionObserver | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const report = usePreservedCallback(onSeen);

  const clearTimer = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }, []);

  const stop = useCallback(() => {
    clearTimer();
    visible.current = false;
    observer.current?.disconnect();
    observer.current = null;
  }, [clearTimer]);

  const startTimer = usePreservedCallback(() => {
    if (timer.current || seen.current || !visible.current) return;
    if (document.visibilityState !== 'visible') return;
    timer.current = setTimeout(() => {
      timer.current = null;
      // 그사이 앱·탭이 배경으로 갔으면 세지 않고 돌아올 때 다시 잼
      if (document.visibilityState !== 'visible') return;
      seen.current = true;
      stop();
      report();
    }, SEEN_MS);
  });

  useEffect(() => {
    // 돌아왔을 때 보이는 비율이 그대로면 관찰 알림이 오지 않아 직접 다시 잼
    const onVisibility = () => {
      if (document.visibilityState === 'visible') startTimer();
      else clearTimer();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      stop();
    };
  }, [clearTimer, startTimer, stop]);

  return useCallback(
    (element: T | null) => {
      stop();
      if (!element || !enabled || seen.current || typeof IntersectionObserver === 'undefined') {
        return;
      }
      observer.current = new IntersectionObserver(
        (entries) => {
          // 멈춘 뒤 늦게 온 알림은 무시
          if (seen.current) return;
          // 빠르게 넘기면 여러 알림이 묶여 와서 마지막 상태로 판단
          const entry = entries[entries.length - 1];
          visible.current = entry !== undefined && entry.intersectionRatio >= SEEN_RATIO;
          if (visible.current) startTimer();
          else clearTimer();
        },
        { threshold: [0, SEEN_RATIO] },
      );
      observer.current.observe(element);
    },
    [clearTimer, enabled, startTimer, stop],
  );
}
