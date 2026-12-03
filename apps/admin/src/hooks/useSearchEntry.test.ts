import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useSearchEntry } from './useSearchEntry';

const setup = (entry: string | undefined) => {
  const onEnter = vi.fn();
  const clearEntry = vi.fn();
  const view = renderHook(
    (props: { entry: string | undefined }) => useSearchEntry(props.entry, onEnter, clearEntry),
    { initialProps: { entry } },
  );
  return { ...view, onEnter, clearEntry };
};

describe('useSearchEntry', () => {
  it('진입값을 한 번 처리하고 주소에서 지운다', () => {
    const { onEnter, clearEntry, rerender } = setup('1029');
    expect(onEnter).toHaveBeenCalledOnce();
    expect(onEnter).toHaveBeenCalledWith('1029');
    expect(clearEntry).toHaveBeenCalledOnce();
    // 지우기 전 같은 값으로 다시 그려도 다시 처리하지 않음
    rerender({ entry: '1029' });
    expect(onEnter).toHaveBeenCalledOnce();
  });

  it('주소에서 지워진 뒤에는 같은 값도 다시 받는다', () => {
    const { onEnter, rerender } = setup('1029');
    rerender({ entry: undefined });
    rerender({ entry: '1029' });
    expect(onEnter).toHaveBeenCalledTimes(2);
  });

  it('진입값이 없으면 아무것도 하지 않는다', () => {
    const { onEnter, clearEntry } = setup(undefined);
    expect(onEnter).not.toHaveBeenCalled();
    expect(clearEntry).not.toHaveBeenCalled();
  });
});
