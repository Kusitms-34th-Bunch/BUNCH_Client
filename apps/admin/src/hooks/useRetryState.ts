import { useState } from 'react';

type QueryState = {
  isError: boolean;
  hasData: boolean;
  /** 실패 원인. 다시 받는 동안 조회는 오류를 비우지만 마지막 실패를 기억해 돌려줌 */
  error?: unknown;
  /** 지금 조회를 가리키는 값(탭·조건·대상). 누른 뒤 바뀌면 그 다시 받기는 새 조회를 붙잡지 않음 */
  queryKey: string;
};

const FOCUSABLE = 'a[href], button, input, select, textarea, [tabindex]';

/** 초점이 사라졌을 때만(누른 버튼이 성공으로 사라짐) 그 자리를 이을 곳으로 옮김 */
export const focusIfLost = (target: HTMLElement | null | undefined) => {
  requestAnimationFrame(() => {
    const active = document.activeElement;
    if (active && active !== document.body && active.isConnected) return;
    if (!target?.isConnected) return;
    // 초점을 받을 수 없는 제목 등은 프로그램으로만 받게
    if (!target.matches(FOCUSABLE)) target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
  });
};

/**
 * 받은 값 없이 실패한 조회의 「다시 시도」 표시
 * - 누른 다시 받기가 끝날 때까지는 조회가 받는 중으로 바뀌어도 안내·버튼을 그대로 둬 누른 버튼의 초점을 지킴
 * - 탭·조건·대상이 바뀐 새 조회는 실패가 아니므로 보이지 않음(누른 요청만 붙잡음)
 * - 성공해 버튼이 사라지면 `focusAfter`(없으면 버튼이 있던 Drawer)로 초점을 옮김
 */
export function useRetryState({ isError, hasData, error, queryKey }: QueryState) {
  // 누른 다시 받기가 진행 중인 조회(끝나면 null)
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const pending = pendingKey === queryKey;
  const [lastError, setLastError] = useState<unknown>(null);
  // 렌더 중 값 맞추기(마지막 실패 원인을 기억하고, 값을 받으면 비움). 「다시 시도」를 보이는 동안의 판단에만 씀
  if (!hasData && isError && error !== undefined && error !== lastError) setLastError(error);
  if (hasData && lastError !== null) setLastError(null);
  const showRetry = !hasData && (isError || pending);

  const retry = (
    refetch: () => Promise<unknown>,
    focusAfter?: () => HTMLElement | null | undefined,
  ) => {
    if (pending) return;
    const key = queryKey;
    const dialog = document.activeElement?.closest<HTMLElement>('[role="dialog"]');
    setPendingKey(key);
    void refetch().finally(() => {
      // 그사이 다른 조회를 누른 것이 아니면 내림
      setPendingKey((current) => (current === key ? null : current));
      focusIfLost(focusAfter?.() ?? dialog);
    });
  };

  return { showRetry, retrying: showRetry && pending, retry, lastError };
}
