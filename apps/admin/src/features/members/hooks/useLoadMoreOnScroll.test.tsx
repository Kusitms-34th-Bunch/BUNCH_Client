import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useLoadMoreOnScroll } from './useLoadMoreOnScroll';

// 끝 표시가 보이는 순간을 테스트에서 직접 일으킴
let notify: ((visible: boolean) => void) | null = null;
const observe = vi.fn();
const disconnect = vi.fn();
vi.stubGlobal(
  'IntersectionObserver',
  class {
    constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
      notify = (visible) => callback([{ isIntersecting: visible }]);
    }
    observe = observe;
    disconnect = disconnect;
  },
);

afterEach(() => {
  notify = null;
  observe.mockClear();
  disconnect.mockClear();
});

function List(props: { enabled: boolean; loading: boolean; loadMore: () => void }) {
  const endRef = useLoadMoreOnScroll(props);
  return <div ref={endRef} />;
}

describe('useLoadMoreOnScroll', () => {
  it('끝 표시가 보이면 다음 묶음을 받는다', () => {
    const loadMore = vi.fn();
    render(<List enabled loading={false} loadMore={loadMore} />);
    expect(observe).toHaveBeenCalledOnce();
    notify?.(true);
    expect(loadMore).toHaveBeenCalledOnce();
  });

  it('받는 중에는 다시 부르지 않고, 멈추면 지켜보지 않는다', () => {
    const loadMore = vi.fn();
    const { rerender } = render(<List enabled loading loadMore={loadMore} />);
    notify?.(true);
    expect(loadMore).not.toHaveBeenCalled();

    rerender(<List enabled={false} loading={false} loadMore={loadMore} />);
    expect(disconnect).toHaveBeenCalled();
    expect(observe).toHaveBeenCalledOnce();
  });
});
