import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SEEN_MS, useSeenFor } from './useSeenFor';

// 보이는 비율을 테스트에서 직접 바꿈
let notify: (ratio: number) => void = () => {};
let disconnects = 0;
beforeEach(() => {
  vi.useFakeTimers();
  disconnects = 0;
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: (entries: { intersectionRatio: number }[]) => void) {
        notify = (ratio) => callback([{ intersectionRatio: ratio }]);
      }
      observe() {}
      disconnect() {
        disconnects += 1;
      }
    },
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function Card({ onSeen, enabled = true }: { onSeen: () => void; enabled?: boolean }) {
  const ref = useSeenFor<HTMLDivElement>(onSeen, enabled);
  return <div ref={ref} />;
}

const show = (ratio: number) => {
  act(() => notify(ratio));
};
const wait = (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};

describe('useSeenFor', () => {
  it('절반 이상이 0.5초 넘게 이어서 보이면 한 번 알리고 관찰을 멈춘다', () => {
    const onSeen = vi.fn();
    render(<Card onSeen={onSeen} />);

    show(0.6);
    wait(SEEN_MS - 1);
    expect(onSeen).not.toHaveBeenCalled();
    wait(1);
    expect(onSeen).toHaveBeenCalledTimes(1);
    expect(disconnects).toBeGreaterThan(0);

    show(0.9);
    wait(SEEN_MS);
    expect(onSeen).toHaveBeenCalledTimes(1);
  });

  it('0.5초가 되기 전에 절반 아래로 내려가면(빠르게 넘김) 세지 않고, 다시 보이면 처음부터 잰다', () => {
    const onSeen = vi.fn();
    render(<Card onSeen={onSeen} />);

    show(0.6);
    wait(300);
    show(0.2);
    wait(SEEN_MS);
    expect(onSeen).not.toHaveBeenCalled();

    show(0.5);
    wait(SEEN_MS);
    expect(onSeen).toHaveBeenCalledTimes(1);
  });

  it('꺼져 있으면(숨긴 카드) 관찰하지 않는다', () => {
    const onSeen = vi.fn();
    render(<Card onSeen={onSeen} enabled={false} />);
    show(1);
    wait(SEEN_MS);
    expect(onSeen).not.toHaveBeenCalled();
  });

  it('재는 중에 사라지거나(언마운트) 꺼지면(숨김) 알리지 않는다', () => {
    const onSeen = vi.fn();
    const { unmount } = render(<Card onSeen={onSeen} />);
    show(0.8);
    unmount();
    wait(SEEN_MS);
    expect(onSeen).not.toHaveBeenCalled();

    const { rerender } = render(<Card onSeen={onSeen} />);
    show(0.8);
    rerender(<Card onSeen={onSeen} enabled={false} />);
    wait(SEEN_MS);
    expect(onSeen).not.toHaveBeenCalled();
  });

  it('그사이 앱·탭이 배경으로 가면 세지 않고, 돌아왔을 때 그대로 보이면(관찰 알림 없이도) 다시 잰다', () => {
    const onSeen = vi.fn();
    render(<Card onSeen={onSeen} />);
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    show(0.8);
    wait(200);
    visibility.mockReturnValue('hidden');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    wait(SEEN_MS);
    expect(onSeen).not.toHaveBeenCalled();

    // 스크롤하지 않고 돌아옴(보이는 비율이 그대로라 관찰 알림은 없음)
    visibility.mockReturnValue('visible');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    wait(SEEN_MS);
    expect(onSeen).toHaveBeenCalledTimes(1);
    visibility.mockRestore();
  });
});
