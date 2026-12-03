import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BUNCH_HOME_MESSAGES } from '../../constants/messages';
import { BunchNotificationsScreen } from './BunchNotificationsScreen';

describe('BunchNotificationsScreen 설정 안내 줄', () => {
  it('누르면 알림 설정(MY 7.3)으로 가는 링크다(5.12.1 상세 3)', () => {
    render(
      <BunchNotificationsScreen
        bunchName="여행쥬아"
        notifications={[]}
        hasUnread={false}
        onBack={vi.fn()}
        onReadAll={vi.fn(() => Promise.resolve())}
        onOpen={vi.fn()}
      />,
    );

    expect(
      screen.getByRole('link', { name: BUNCH_HOME_MESSAGES.notificationSettingsNudge }),
    ).toHaveAttribute('href', '/my/notifications');
  });
});

describe('BunchNotificationsScreen 돌아왔을 때 스크롤', () => {
  const list = [{ id: '1', title: '좋아요', description: '번들', time: '방금 전', unread: true }];
  const renderScreen = (notifications: typeof list | undefined) => (
    <BunchNotificationsScreen
      bunchName="여행쥬아"
      notifications={notifications}
      hasUnread
      onBack={vi.fn()}
      onReadAll={vi.fn(() => Promise.resolve())}
      onOpen={vi.fn()}
    />
  );
  // jsdom은 scrollTop을 저장하지 않아 값만 받아 둠
  const trackScroll = (main: HTMLElement) => {
    let top = 0;
    Object.defineProperty(main, 'scrollTop', {
      configurable: true,
      get: () => top,
      set: (value: number) => {
        top = value;
      },
    });
  };

  afterEach(() => {
    window.history.replaceState(null, '');
  });

  it('내린 위치를 저장했다가 같은 history 항목으로 다시 그리면 그 위치로 간다(#736)', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      window.history.replaceState(null, '');
      const first = render(renderScreen(list));
      const leaving = first.container.querySelector('main')!;
      trackScroll(leaving);
      leaving.scrollTop = 420;
      fireEvent.scroll(leaving);
      act(() => {
        vi.advanceTimersByTime(100);
      });
      first.unmount();

      const { container, rerender } = render(renderScreen(undefined));
      const main = container.querySelector('main')!;
      trackScroll(main);
      rerender(renderScreen(list));

      expect(main.scrollTop).toBe(420);
    } finally {
      vi.useRealTimers();
    }
  });

  it('다른 항목에 저장한 위치는 새로 들어온 항목에서 쓰지 않아 맨 위다', () => {
    window.history.replaceState({ pageScroll: 420 }, '');
    window.history.pushState(null, '');
    const { container, rerender } = render(renderScreen(undefined));
    const main = container.querySelector('main')!;
    trackScroll(main);

    rerender(renderScreen(list));

    expect(main.scrollTop).toBe(0);
  });

  it('상세에서 같은 history 항목으로 돌아오면 목록을 받은 뒤 저장한 위치로 간다(#736)', () => {
    window.history.replaceState({ pageScroll: 300 }, '');
    const { container, rerender } = render(renderScreen(undefined));
    const main = container.querySelector('main')!;
    trackScroll(main);

    rerender(renderScreen(list));

    expect(main.scrollTop).toBe(300);
  });
});
