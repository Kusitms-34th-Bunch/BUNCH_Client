/**
 * 웹 프로세스가 끝나 다시 불러오는 동안 스플래시를 다시 덮는 상태
 * 찍어 둔 화면으로 덮으면 눌러도 반응 없는 옛 화면이 몇 초 보이고, 걷히면 필터·스크롤이 처음 상태로 바뀌어 다시 시작임을 감췄음
 * 덮은 뒤 보이는 WebView가 다 그리거나(appReady)·로드에 실패하거나·안전장치 시간이 지나면 걷음
 */
export function createReloadCover({
  fallbackMs,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
}: {
  fallbackMs: number;
  setTimer?: (run: () => void, ms: number) => unknown;
  clearTimer?: (timer: never) => void;
}) {
  let covering = false;
  // 마지막으로 걷힌 이유가 다시 그린 신호였는지(실패·안전장치면 false)
  let endedReady = false;
  let timer: unknown;
  const listeners = new Set<(covering: boolean) => void>();
  const emit = () => listeners.forEach((listener) => listener(covering));

  const end = (reason: 'ready' | 'failed') => {
    if (!covering) return;
    covering = false;
    endedReady = reason === 'ready';
    clearTimer(timer as never);
    emit();
  };

  return {
    /** 덮음. 이미 덮고 있으면 그대로(안전장치 시간도 처음 것 유지) */
    show: () => {
      if (covering) return;
      covering = true;
      timer = setTimer(() => end('failed'), fallbackMs);
      emit();
    },
    /** 다시 불러온 웹이 다 그림(`ready`)·로드 실패(`failed`): 걷음(덮지 않았으면 아무것도 안 함) */
    end,
    isCovering: () => covering,
    /** 마지막 덮개가 다시 그린 신호로 걷혔는지(걷힌 뒤 「불러왔어요」 알림 여부) */
    endedReady: () => endedReady,
    /** 덮음·걷음을 알림. 반환값은 구독 해제 */
    subscribe: (listener: (covering: boolean) => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
