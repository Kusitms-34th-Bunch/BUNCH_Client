import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FeedCaughtUp } from './FeedCaughtUp';

const haptic = vi.hoisted(() => vi.fn());
vi.mock('@/shared/lib/native/haptic', () => ({ playHaptic: haptic }));
// 로티 엔진 대신 받은 재생 옵션만 기록
vi.mock('@/shared/lib/lottieLight', () => ({
  LottieLight: ({ autoplay, segment }: { autoplay?: boolean; segment?: [number, number] }) => (
    <span
      data-testid="lottie"
      data-autoplay={String(autoplay)}
      data-still={String(Boolean(segment))}
    />
  ),
}));

// 안내가 바로 화면에 들어온 것으로 봄
class VisibleObserver {
  private readonly callback: IntersectionObserverCallback;
  constructor(callback: IntersectionObserverCallback) {
    this.callback = callback;
  }
  observe() {
    this.callback(
      [{ isIntersecting: true } as IntersectionObserverEntry],
      this as unknown as IntersectionObserver,
    );
  }
  unobserve() {}
  disconnect() {}
}

beforeEach(() => vi.stubGlobal('IntersectionObserver', VisibleObserver));
afterEach(() => {
  vi.unstubAllGlobals();
  haptic.mockClear();
});

describe('FeedCaughtUp 끝 안내', () => {
  it('처음 보이면 체크 로티를 재생하고 햅틱을 한 번 울린다', async () => {
    render(<FeedCaughtUp kind="all" />);
    const lottie = await screen.findByTestId('lottie');
    expect(lottie.dataset.autoplay).toBe('true');
    expect(haptic).toHaveBeenCalledWith('tap');
  });

  it('상세에서 뒤로 돌아오면 재생·햅틱·글자 페이드 없이 완성된 체크만 보인다(#647)', async () => {
    render(<FeedCaughtUp kind="all" replay={false} />);
    const lottie = await screen.findByTestId('lottie');
    expect(lottie.dataset.autoplay).toBe('false');
    expect(lottie.dataset.still).toBe('true');
    expect(haptic).not.toHaveBeenCalled();
    expect(screen.getByText('모든 피드를 확인했어요').className).not.toMatch(/opacity-0|animate-/);
  });

  it('구간 안내(축하)도 뒤로 돌아오면 재생하지 않는다', async () => {
    render(<FeedCaughtUp kind="following" replay={false} />);
    const lottie = await screen.findByTestId('lottie');
    expect(lottie.dataset.autoplay).toBe('false');
    expect(lottie.dataset.still).toBe('true');
    expect(
      screen.getByText('팔로우한 번치의 소식을 모두 확인했어요').parentElement?.className,
    ).not.toMatch(/opacity-0|animate-/);
  });
});
