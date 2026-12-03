import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useRetryState } from './useRetryState';

type Props = { isError: boolean; hasData: boolean; error?: unknown; queryKey?: string };

const setup = (initialProps: Props) =>
  renderHook((props: Props) => useRetryState({ queryKey: 'a', ...props }), { initialProps });

describe('useRetryState', () => {
  it('값 없이 실패하면 보이고, 누른 다시 받기가 끝날 때까지 실패 상태가 풀려도 그대로 둔다', async () => {
    const { result, rerender } = setup({ isError: true, hasData: false });
    expect(result.current).toMatchObject({ showRetry: true, retrying: false });

    let finish = () => {};
    act(() =>
      result.current.retry(
        () =>
          new Promise<void>((resolve) => {
            finish = resolve;
          }),
      ),
    );
    // 다시 받기 시작: 조회는 받는 중으로 바뀌어 isError가 꺼짐
    rerender({ isError: false, hasData: false });
    expect(result.current).toMatchObject({ showRetry: true, retrying: true });

    // 다시 실패
    rerender({ isError: true, hasData: false });
    await act(() => {
      finish();
      return Promise.resolve();
    });
    expect(result.current).toMatchObject({ showRetry: true, retrying: false });
  });

  it('누르지 않았는데 새 조회를 받는 중이면(탭·조건·대상 바뀜) 보이지 않는다', () => {
    const { result, rerender } = setup({ isError: true, hasData: false });
    rerender({ isError: false, hasData: false });
    expect(result.current.showRetry).toBe(false);
  });

  it('값을 받으면 내리고, 받은 값이 있는 채 다시 받기만 실패해도 보이지 않는다', () => {
    const { result, rerender } = setup({ isError: true, hasData: false });
    rerender({ isError: false, hasData: true });
    expect(result.current.showRetry).toBe(false);
    rerender({ isError: true, hasData: true });
    expect(result.current.showRetry).toBe(false);
  });

  it('다시 받는 동안 조회가 오류를 비워도 마지막 실패 원인을 돌려준다', () => {
    const notFound = new Error('404');
    const { result, rerender } = setup({ isError: true, hasData: false, error: notFound });
    rerender({ isError: false, hasData: false, error: null });
    expect(result.current.lastError).toBe(notFound);
  });

  it('받은 값이 있는 채 다시 받기만 실패해도 실패 원인을 기억하지 않고 렌더가 멈춘다', () => {
    const { result } = setup({ isError: true, hasData: true, error: new Error('500') });
    expect(result.current.lastError).toBeNull();
  });

  it('누른 다시 받기가 끝나기 전에 탭·대상을 바꾸면 새 조회에는 보이지 않는다', () => {
    const { result, rerender } = setup({ isError: true, hasData: false, queryKey: 'members' });
    act(() => result.current.retry(() => new Promise<void>(() => {})));
    rerender({ isError: false, hasData: false, queryKey: 'members' });
    expect(result.current.showRetry).toBe(true);

    rerender({ isError: false, hasData: false, queryKey: 'bunches' });
    expect(result.current.showRetry).toBe(false);
  });
});
