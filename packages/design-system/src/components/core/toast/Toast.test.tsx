import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  setIgnoredToastRepeats,
  setToastPresenter,
  toast,
  type ToastPresentation,
} from './showToast';
import { Toast } from './Toast';
import { Toaster } from './Toaster';

describe('Toast', () => {
  it('renders the message', () => {
    render(<Toast>저장했어요.</Toast>);

    expect(screen.getByText('저장했어요.')).toBeTruthy();
  });

  it('renders the success icon as decorative', () => {
    const { container } = render(<Toast icon="success">저장했어요.</Toast>);

    expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    expect(container.querySelector('span[aria-hidden="true"] svg')).toBeTruthy();
    expect(container.querySelector('svg')?.getAttribute('width')).toBe('24');
    expect(container.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('renders no icon by default', () => {
    const { container } = render(<Toast>저장했어요.</Toast>);

    expect(container.querySelector('svg')).toBeNull();
  });

  it('renders an action button that calls onClick', () => {
    const onClick = vi.fn();
    render(<Toast action={{ label: '공유', onClick }}>링크를 복사했어요.</Toast>);

    fireEvent.click(screen.getByRole('button', { name: '공유' }));

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('renders no button without an action', () => {
    render(<Toast>저장했어요.</Toast>);

    expect(screen.queryByRole('button')).toBeNull();
  });

  it('keeps className and native attributes', () => {
    render(
      <Toast className="custom" data-testid="toast">
        저장했어요.
      </Toast>,
    );

    expect(screen.getByTestId('toast').className).toContain('custom');
  });
});

// sonner는 토스트를 setTimeout으로 한 틱 늦게 반영하고 제거도 타이머로 예약. act 하나 안에서는 갱신이 모여 반영되므로 시간을 단계로 나눠 진행
describe('toast()', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  const advance = (ms: number) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });

  const show = async (...args: Parameters<typeof toast>) => {
    act(() => {
      toast(...args);
    });
    await advance(10);
  };

  it('shows the message in a polite live region named 알림', async () => {
    render(<Toaster />);

    await show('live region 확인');

    const region = screen.getByLabelText('알림');
    expect(region.getAttribute('aria-live')).toBe('polite');
    expect(region.getAttribute('aria-relevant')).toBe('additions text');
    expect(region.getAttribute('aria-atomic')).toBe('false');
    expect(within(region).getByText('live region 확인')).toBeTruthy();
  });

  it('puts the action button inside the live region and lets it take focus', async () => {
    render(<Toaster />);
    await show('버튼 접근', { action: { label: '공유', onClick: vi.fn() } });

    const button = within(screen.getByLabelText('알림')).getByRole('button', { name: '공유' });
    expect(button.getAttribute('tabindex')).not.toBe('-1');
    button.focus();
    expect(document.activeElement).toBe(button);
  });

  it('closes by itself after 3 seconds without an action', async () => {
    render(<Toaster />);
    await show('3초 뒤 닫힘');

    await advance(2500);
    expect(screen.queryByText('3초 뒤 닫힘')).toBeTruthy();

    await advance(1500);
    expect(screen.queryByText('3초 뒤 닫힘')).toBeNull();
  });

  it('closes a toast with an action after 5 seconds', async () => {
    render(<Toaster />);
    await show('액션 5초 뒤 닫힘', { action: { label: '공유', onClick: vi.fn() } });

    await advance(4500);
    expect(screen.queryByText('액션 5초 뒤 닫힘')).toBeTruthy();

    await advance(1500);
    expect(screen.queryByText('액션 5초 뒤 닫힘')).toBeNull();
  });

  it('lets duration override the default for a toast with an action', async () => {
    render(<Toaster />);
    await show('액션 2초 뒤 닫힘', {
      duration: 2000,
      action: { label: '공유', onClick: vi.fn() },
    });

    await advance(2500);

    expect(screen.queryByText('액션 2초 뒤 닫힘')).toBeNull();
  });

  it('never closes by itself with Infinity', async () => {
    render(<Toaster />);
    await show('계속 보임', { duration: Infinity });

    await advance(60_000);

    expect(screen.queryByText('계속 보임')).toBeTruthy();
  });

  it('calls the action and closes the toast', async () => {
    const onClick = vi.fn();
    render(<Toaster />);
    await show('액션 후 닫힘', { action: { label: '공유', onClick } });

    fireEvent.click(screen.getByRole('button', { name: '공유' }));
    await advance(50);
    await advance(500);

    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('액션 후 닫힘')).toBeNull();
  });

  it('stretches the toast to the list width by default', async () => {
    render(<Toaster />);
    await show('위치 확인');

    const message = within(screen.getByLabelText('알림')).getByText('위치 확인');
    const toast = message.closest('div[class*="rounded-r6"]') as HTMLElement;
    expect(toast.className).toContain('w-full');
    expect(toast.className.split(' ')).not.toContain('mx-auto');
  });

  it('lets only the visible toast take touches, not the list', async () => {
    render(<Toaster />);
    await show('터치 확인');

    const message = within(screen.getByLabelText('알림')).getByText('터치 확인');
    const toast = message.closest('div[class*="rounded-r6"]') as HTMLElement;
    expect(toast.className).toContain('pointer-events-auto');
    // 목록 항목의 빈 자리는 터치를 통과시킴
    expect(toast.closest('li')?.className).toContain('pointer-events-none');
  });

  it('places the toast in the top list with position top', async () => {
    render(<Toaster />);
    await show('위쪽 토스트', { position: 'top' });

    const list = within(screen.getByLabelText('알림')).getByText('위쪽 토스트').closest('ol');
    expect(list?.getAttribute('data-y-position')).toBe('top');
  });

  it('keeps the toast centered at its content width with fullWidth false', async () => {
    render(<Toaster />);
    await show('내용 폭', { fullWidth: false });

    const message = within(screen.getByLabelText('알림')).getByText('내용 폭');
    const toast = message.closest('div[class*="rounded-r6"]') as HTMLElement;
    expect(toast.className).toContain('mx-auto');
    expect(toast.className.split(' ')).not.toContain('w-full');
  });

  describe('anchors', () => {
    const insetOf = () => document.documentElement.style.getPropertyValue('--toast-anchor-inset');

    // jsdom은 레이아웃이 없어 위 끝(top)과 크기를 직접 정함
    const addAnchor = (
      kind: string,
      top: number,
      { height = 60, inert = false }: { height?: number; inert?: boolean } = {},
    ) => {
      const element = document.createElement('div');
      element.dataset.toastAnchor = kind;
      element.inert = inert;
      element.getBoundingClientRect = () =>
        ({ top, width: 375, height, bottom: top + height }) as DOMRect;
      document.body.append(element);
      return element;
    };

    beforeEach(() => {
      vi.stubGlobal('innerHeight', 800);
    });

    afterEach(() => {
      for (const anchor of document.querySelectorAll('[data-toast-anchor]')) anchor.remove();
      document.documentElement.style.removeProperty('--toast-anchor-inset');
      vi.unstubAllGlobals();
    });

    it('puts the toast 4px above a bottom wrapper', async () => {
      addAnchor('wrapper', 720);
      render(<Toaster />);

      await show('wrapper 위');

      expect(insetOf()).toBe('84px');
    });

    it('puts the toast 16px above a bottom tab bar', async () => {
      addAnchor('tab-bar', 700);
      render(<Toaster />);

      await show('탭 막대 위');

      expect(insetOf()).toBe('116px');
    });

    it('puts the toast 16px above a floating button when there is no tab bar', async () => {
      addAnchor('floating', 690, { height: 52 });
      render(<Toaster />);

      await show('플로팅 버튼 위');

      expect(insetOf()).toBe('126px');
    });

    it('keeps the tab bar position even if a floating button sits above it', async () => {
      addAnchor('tab-bar', 700);
      addAnchor('floating', 630, { height: 52 });
      render(<Toaster />);

      await show('탭 막대와 플로팅 버튼');

      expect(insetOf()).toBe('116px');
    });

    it('follows the highest anchor when several are visible', async () => {
      addAnchor('wrapper', 720);
      addAnchor('tab-bar', 650);
      render(<Toaster />);

      await show('가장 높은 앵커');

      expect(insetOf()).toBe('166px');
    });

    it('ignores hidden anchors and screens leaving during a transition', async () => {
      addAnchor('wrapper', 720, { height: 0 });
      addAnchor('wrapper', 600, { inert: true });
      render(<Toaster />);

      await show('앵커 없음');

      expect(insetOf()).toBe('');
    });

    it('ignores anchors with an unknown kind', async () => {
      addAnchor('sidebar', 600);
      render(<Toaster />);

      await show('알 수 없는 앵커');

      expect(insetOf()).toBe('');
    });

    it('measures again on the next frame for screen changes made in the same action', async () => {
      render(<Toaster />);

      await show('프레임 뒤 앵커');
      expect(insetOf()).toBe('');

      // 같은 동작에서 탭 막대가 다시 나타남
      addAnchor('tab-bar', 700);
      await advance(20);

      expect(insetOf()).toBe('116px');
    });

    it('clears the previous inset when the next toast has no anchor', async () => {
      const anchor = addAnchor('wrapper', 720);
      render(<Toaster />);
      await show('앵커 있음');
      expect(insetOf()).toBe('84px');

      anchor.remove();
      await show('앵커 없음');

      expect(insetOf()).toBe('');
    });
  });

  it('replaces the previous toast with the new one', async () => {
    render(<Toaster />);
    await show('첫 번째');
    await show('두 번째');
    await advance(50);
    await advance(500);

    expect(screen.queryByText('첫 번째')).toBeNull();
    expect(screen.getByText('두 번째')).toBeTruthy();
  });

  it('restarts the display time when replaced', async () => {
    render(<Toaster />);
    await show('다시 센 첫 번째');
    await advance(2500);
    await show('다시 센 두 번째');

    await advance(2500);

    expect(screen.queryByText('다시 센 두 번째')).toBeTruthy();
  });

  describe('repeats', () => {
    const FAILURE = '일시적인 오류';
    let unregisterIgnored = () => {};
    beforeEach(() => {
      unregisterIgnored = setIgnoredToastRepeats([FAILURE, '연결 중']);
    });
    afterEach(() => unregisterIgnored());

    const presenter = () => {
      const present = vi.fn((_toast: ToastPresentation) => true);
      return { present, unregister: setToastPresenter({ show: present, hide: vi.fn() }) };
    };
    const refreshes = (present: ReturnType<typeof presenter>['present']) =>
      present.mock.calls.map(([presentation]) => presentation.refresh === true);

    it('asks the presenter to refresh a registered message still shown, then shows it anew', async () => {
      const { present, unregister } = presenter();

      await show(FAILURE);
      await show(FAILURE);
      await advance(3000);
      await show(FAILURE);
      expect(refreshes(present)).toEqual([false, true, false]);
      unregister();
    });

    it('keeps the web toast in place and restarts its 3 seconds', async () => {
      render(<Toaster />);
      await show(FAILURE);
      await advance(2000);
      await show(FAILURE);
      expect(screen.getAllByText(FAILURE)).toHaveLength(1);

      await advance(2000);
      expect(screen.getByText(FAILURE)).toBeTruthy();
      await advance(1500);
      expect(screen.queryByText(FAILURE)).toBeNull();
    });

    it('refreshes a web toast still shown even after its 3 seconds of wall clock (paused timer)', async () => {
      render(<Toaster />);
      await show(FAILURE);
      const first = screen.getByText(FAILURE);
      // 화면이 숨겨져 sonner 타이머가 멈춘 경우처럼 시각만 지남
      vi.setSystemTime(Date.now() + 4000);
      await show(FAILURE);
      expect(screen.getByText(FAILURE)).toBe(first);
      await advance(3500);
    });

    it('restarts the full 3 seconds on refresh even after the timer was paused', async () => {
      const setHidden = (hidden: boolean) => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
        act(() => {
          document.dispatchEvent(new Event('visibilitychange'));
        });
      };
      render(<Toaster />);
      await show(FAILURE);
      await advance(2000);
      // 화면이 숨겨진 동안 sonner 타이머가 멈추며 남은 시간(약 1초)을 줄여 둠
      setHidden(true);
      await advance(4000);
      setHidden(false);

      await show(FAILURE);
      await advance(2000);
      expect(screen.getByText(FAILURE)).toBeTruthy();
      await advance(1500);
      expect(screen.queryByText(FAILURE)).toBeNull();
      Reflect.deleteProperty(document, 'hidden');
    });

    it('keeps refreshing on the web while the web toast is shown, without asking the presenter', async () => {
      render(<Toaster />);
      await show(FAILURE);
      const first = screen.getByText(FAILURE);
      const { present, unregister } = presenter();

      await show(FAILURE);
      expect(present).not.toHaveBeenCalled();
      expect(screen.getByText(FAILURE)).toBe(first);
      unregister();
      await advance(3500);
    });

    it('shows a registered message anew after the web toast is closed', async () => {
      render(<Toaster />);
      await show(FAILURE);
      await advance(3500);
      await show(FAILURE);
      expect(screen.getByText(FAILURE)).toBeTruthy();
    });

    it('keeps showing other messages anew (re-copy)', async () => {
      const { present, unregister } = presenter();

      await show('복사했어요');
      await show('복사했어요');
      await show(FAILURE);
      await show('복사했어요');
      await show(FAILURE);
      expect(refreshes(present)).toEqual([false, false, false, false, false]);
      unregister();
    });

    it('never refreshes a registered message with an action or without auto close', async () => {
      const { present, unregister } = presenter();
      const onClick = vi.fn();

      await show(FAILURE, { action: { label: '다시 시도', onClick } });
      await show(FAILURE, { action: { label: '다시 시도', onClick } });
      await show('연결 중', { duration: Infinity });
      await show('연결 중', { duration: Infinity });
      expect(refreshes(present)).toEqual([false, false, false, false]);
      unregister();
    });

    it('shows anew when the same message comes at the other position', async () => {
      render(<Toaster />);
      await show(FAILURE);
      await show(FAILURE, { position: 'top' });
      await advance(400);
      expect(screen.getAllByText(FAILURE)).toHaveLength(1);
      expect(
        screen.getByText(FAILURE).closest('[data-y-position]')?.getAttribute('data-y-position'),
      ).toBe('top');
    });

    it('shows anew after the presenter that showed it is unregistered', async () => {
      const first = presenter();
      await show(FAILURE);
      first.unregister();

      const second = presenter();
      await show(FAILURE);
      expect(refreshes(second.present)).toEqual([false]);
      second.unregister();
    });

    it('registers messages through Toaster and releases them on unmount', async () => {
      unregisterIgnored();
      const { present, unregister } = presenter();
      const { unmount } = render(<Toaster ignoreRepeatsOf={['토스터 등록']} />);

      await show('토스터 등록');
      await show('토스터 등록');
      unmount();
      await show('토스터 등록');
      expect(refreshes(present)).toEqual([false, true, false]);
      unregister();
    });
  });

  describe('presenter', () => {
    it('hands bottom toasts to the presenter with resolved duration and skips the web toast', async () => {
      const present = vi.fn(() => true);
      const hide = vi.fn();
      const unregister = setToastPresenter({ show: present, hide });
      render(<Toaster />);
      const onClick = vi.fn();

      await show('되돌렸어요.', { icon: 'success', action: { label: '되돌리기', onClick } });

      expect(present).toHaveBeenCalledWith({
        message: '되돌렸어요.',
        icon: 'success',
        action: { label: '되돌리기', onClick },
        duration: 5000,
        fullWidth: true,
      });
      expect(screen.queryByText('되돌렸어요.')).toBeNull();

      await show('계속 보여요', { duration: Infinity });
      expect(present).toHaveBeenLastCalledWith(expect.objectContaining({ duration: null }));

      unregister();
      expect(hide).toHaveBeenCalled();
    });

    it('keeps top toasts and refused toasts on the web, closing the presenter toast', async () => {
      const present = vi.fn(() => false);
      const hide = vi.fn();
      const unregister = setToastPresenter({ show: present, hide });
      render(<Toaster />);

      await show('웹으로');
      expect(screen.getByText('웹으로')).toBeTruthy();
      expect(hide).toHaveBeenCalledTimes(1);

      await show('위쪽', { position: 'top' });
      expect(present).toHaveBeenCalledTimes(1);
      expect(screen.getByText('위쪽')).toBeTruthy();
      unregister();
    });
  });
});
