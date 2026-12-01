import type * as DesignSystem from '@app/design-system';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
// 알림 container는 가짜 서버 응답에 기댐(PR의 `--changed`가 handler 변경 때 이 테스트를 고르게)
import { mockDb } from '@/mocks/db';
import { MOCK_BUNCH_ID, MOCK_SECOND_BUNCH_ID } from '@/mocks/db/seed';
import { fail, ok } from '@/mocks/lib/envelope';
import { server } from '@/mocks/server';
import { createQueryWrapper, createTestQueryClient } from '@/shared/query/testing';
import { BUNCH_HOME_MESSAGES } from '../../constants/messages';
import { BunchHomeHeader } from '../BunchHomeHeader';
import { BunchNotifications } from './BunchNotifications';
import { BunchNotificationsScreen } from './BunchNotificationsScreen';

type ToastArgs = Parameters<typeof DesignSystem.toast>;
const toast = vi.fn<(..._args: ToastArgs) => void>();
const back = vi.fn();
const replace = vi.fn();
const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ back, replace, push }) }));
vi.mock('@app/design-system', async (importOriginal) => ({
  ...(await importOriginal<typeof DesignSystem>()),
  toast: (...args: ToastArgs) => toast(...args),
}));

beforeEach(() => {
  vi.clearAllMocks();
});

describe('BunchNotificationsScreen', () => {
  it('목록을 아직 모르면 「모두 읽음」을 눌러도 읽음 처리를 하지 않는다(받는 중 안내는 감싼 경계가 읽음)', async () => {
    const onReadAll = vi.fn(() => Promise.resolve());
    render(
      <BunchNotificationsScreen
        bunchName={undefined}
        notifications={undefined}
        hasUnread={false}
        onBack={vi.fn()}
        onReadAll={onReadAll}
        onOpen={vi.fn()}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: '모두 읽음' }));

    expect(onReadAll).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });
});

describe('알림 입구', () => {
  it('번치 홈 헤더의 「알림」은 알림 목록으로 가는 링크다', () => {
    render(
      <BunchHomeHeader
        bunchName="여행가조"
        onBunchClick={vi.fn()}
        switcherOpen={false}
        className="bg-surface-brand-subtle-1"
      />,
    );

    expect(screen.getByRole('link', { name: '알림' })).toHaveAttribute(
      'href',
      '/bunch/notifications',
    );
  });

  it('읽지 않은 알림이 있으면 점 있는 종과 링크 이름으로 알린다', () => {
    render(
      <BunchHomeHeader
        bunchName="여행가조"
        onBunchClick={vi.fn()}
        switcherOpen={false}
        className="bg-surface-brand-subtle-1"
        hasUnreadNotifications
      />,
    );

    const link = screen.getByRole('link', { name: '알림, 읽지 않은 알림 있음' });
    expect(link).toHaveAttribute('href', '/bunch/notifications');
    expect(link.querySelector('circle')).not.toBeNull();
  });
});

// 시작 데이터: 여행쥬아(내 기본 번치) 알림 4개(앞 3개 읽지 않음, 마지막은 지워진 번들), 퇴근런클럽 읽지 않음 1개
const renderList = () =>
  render(<BunchNotifications />, { wrapper: createQueryWrapper(createTestQueryClient()) });
const cards = async () => within(await screen.findByRole('list')).getAllByRole('button');
const unreadOf = (bunchId: number) =>
  mockDb.get().notifications.filter((item) => item.bunchId === bunchId && !item.readAt).length;

describe('BunchNotifications(가짜 서버)', () => {
  it('지금 번치의 알림을 최신순으로 보여 주고 읽지 않은 알림을 알린다', async () => {
    renderList();

    const list = await cards();
    expect(screen.getByRole('heading', { level: 1, name: '여행쥬아 알림' })).toBeInTheDocument();
    expect(list).toHaveLength(4);
    expect(list[0]).toHaveAccessibleName(expect.stringContaining('새로운 번들 후보가 생겼어요'));
    list
      .slice(0, 3)
      .forEach((card) => expect(card).toHaveAccessibleName(expect.stringContaining('읽지 않음')));
    expect(list[3]).not.toHaveAccessibleName(expect.stringContaining('읽지 않음'));
  });

  it('알림을 누르면 서버에서 읽음이 되고 알림 종류의 화면으로 간다', async () => {
    const user = userEvent.setup();
    renderList();

    const [, bundle] = await cards();
    await user.click(bundle!);

    await waitFor(() => expect(push).toHaveBeenCalledWith('/bunches/1/bundles/1'));
    expect(unreadOf(MOCK_BUNCH_ID)).toBe(2);
    await waitFor(async () =>
      expect((await cards())[1]).not.toHaveAccessibleName(expect.stringContaining('읽지 않음')),
    );
  });

  it('열기 응답이 늦으면(0.3초 넘음) 기다리지 않고 이동한다(#653)', async () => {
    server.use(
      http.post(
        '/api/bunches/:bunchId/notifications/:notificationId/open',
        () => new Promise<never>(() => {}),
      ),
    );
    const user = userEvent.setup();
    renderList();

    const [, bundle] = await cards();
    await user.click(bundle!);

    expect(push).not.toHaveBeenCalled();
    await waitFor(() => expect(push).toHaveBeenCalledWith('/bunches/1/bundles/1'));
  });

  it('같은 알림을 연달아 눌러도 한 번만 연다', async () => {
    const user = userEvent.setup();
    renderList();

    const [, bundle] = await cards();
    await user.dblClick(bundle!);

    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(push).toHaveBeenCalledTimes(1);
  });

  it('갈 화면이 사라진 알림은 이동하지 않고 목록에서 안내한다(#653)', async () => {
    const user = userEvent.setup();
    renderList();

    const list = await cards();
    await user.click(list[3]!);

    await waitFor(() => expect(toast).toHaveBeenCalledWith('삭제된 번들이에요.'));
    expect(push).not.toHaveBeenCalled();
    // 안내 뒤 같은 알림을 다시 누를 수 있음
    await user.click(list[3]!);
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(2));
  });

  const answerOpen = (body: object, delayMs = 0) =>
    server.use(
      http.post('/api/bunches/:bunchId/notifications/:notificationId/open', async () => {
        if (delayMs) await new Promise((resolve) => setTimeout(resolve, delayMs));
        return ok({ notificationId: 1, readAt: '2026-12-01T00:00:00.000Z', ...body });
      }),
    );

  it('번들·초안·댓글이 아닌 알림은 available이 false여도 막지 않고 이동한다(#653)', async () => {
    answerOpen({ available: false, target: null });
    const user = userEvent.setup();
    renderList();

    const [candidates] = await cards();
    await user.click(candidates!);

    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(toast).not.toHaveBeenCalled();
  });

  it('댓글 알림이 available false면 원인을 단정하지 않는 문구로 목록에서 안내한다(#653)', async () => {
    // 첫 알림(후보)을 댓글 알림으로 바꿈(시드에 댓글 알림 없음)
    mockDb.update((state) => ({
      ...state,
      notifications: state.notifications.map((item, index) =>
        index === 0
          ? { ...item, target: { kind: 'BUNDLE_COMMENTS', bunchId: MOCK_BUNCH_ID, bundleId: 1 } }
          : item,
      ),
    }));
    answerOpen({ available: false, target: null });
    const user = userEvent.setup();
    renderList();

    const [comments] = await cards();
    await user.click(comments!);

    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(BUNCH_HOME_MESSAGES.notificationUnavailable),
    );
    expect(push).not.toHaveBeenCalled();
  });

  it('제때 온 열기 응답에 대상이 있으면 그 대상으로 이동한다(#653)', async () => {
    answerOpen({ available: true, target: { kind: 'MEMBERS', bunchId: MOCK_BUNCH_ID } });
    const user = userEvent.setup();
    renderList();

    const [, bundle] = await cards();
    await user.click(bundle!);

    await waitFor(() => expect(push).toHaveBeenCalledWith('/bunch/members'));
  });

  it('응답을 기다리는 사이 화면을 떠나면 이동·안내하지 않는다(#653)', async () => {
    answerOpen({ available: true, target: null }, 100);
    const user = userEvent.setup();
    const { unmount } = renderList();

    const [, bundle] = await cards();
    await user.click(bundle!);
    unmount();

    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(push).not.toHaveBeenCalled();
    expect(toast).not.toHaveBeenCalled();
  });

  it('읽음 처리에 실패해도 이동은 그대로고 실패를 알리지 않는다', async () => {
    server.use(
      http.post('/api/bunches/:bunchId/notifications/:notificationId/open', () => fail(500, 'X')),
    );
    const user = userEvent.setup();
    const client = createTestQueryClient();
    render(<BunchNotifications />, { wrapper: createQueryWrapper(client) });

    await user.click((await cards())[1]!);

    await waitFor(() => expect(push).toHaveBeenCalledWith('/bunches/1/bundles/1'));
    // 실패 처리(공통 토스트를 띄울 수 있는 시점)까지 끝난 뒤 확인
    await waitFor(() =>
      expect(
        client
          .getMutationCache()
          .getAll()
          .map((mutation) => mutation.state.status),
      ).toEqual(['error']),
    );
    expect(toast).not.toHaveBeenCalled();
  });

  // 접근 불가 알림: 이동할 화면이 없어 이 화면에서 안내(명세 072 target.noticeId → 078)
  const addAccessNotice = () =>
    mockDb.update((state) => ({
      ...state,
      notifications: [
        {
          id: 99,
          bunchId: MOCK_BUNCH_ID,
          type: 'MEMBER_REMOVED',
          title: '큐시즘 맛집 번치에서 내보내졌어요',
          body: '',
          createdAt: '2026-11-16T09:00:00.000Z',
          readAt: null,
          target: { kind: 'ACCESS_NOTICE', bunchId: MOCK_BUNCH_ID, noticeId: 2 },
        },
        ...state.notifications,
      ],
    }));

  it('접근 불가 알림을 누르면 이동하지 않고 그 번치의 안내를 띄운다', async () => {
    addAccessNotice();
    const user = userEvent.setup();
    renderList();

    await user.click((await cards())[0]!);

    const dialog = await screen.findByRole('alertdialog', {
      name: '큐시즘 맛집 번치에서 내보내졌어요',
    });
    await user.click(within(dialog).getByRole('button', { name: '번치 목록에서 삭제' }));
    await waitFor(() =>
      expect(mockDb.get().bunchAccessNotices.some((notice) => notice.id === 2)).toBe(false),
    );
    expect(push).not.toHaveBeenCalled();
    // 지운 안내는 다시 열면 받아 둔 값이 아니라 「볼 수 없음」
    await user.click((await cards())[0]!);
    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(BUNCH_HOME_MESSAGES.notificationUnavailable),
    );
    // 닫은 뒤 다른 알림을 다시 열 수 있음
    await user.click((await cards())[2]!);
    await waitFor(() => expect(push).toHaveBeenCalledWith('/bunches/1/bundles/1'));
  });

  it('이미 확인한 안내의 알림이면 볼 수 없다고 알린다', async () => {
    addAccessNotice();
    mockDb.update((state) => ({
      ...state,
      bunchAccessNotices: state.bunchAccessNotices.filter((notice) => notice.id !== 2),
    }));
    const user = userEvent.setup();
    renderList();

    await user.click((await cards())[0]!);

    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(BUNCH_HOME_MESSAGES.notificationUnavailable),
    );
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(push).not.toHaveBeenCalled();
  });

  it('「모두 읽음」은 지금 번치의 알림만 서버에서 읽음으로 바꾸고 결과를 알린다', async () => {
    const user = userEvent.setup();
    renderList();
    await cards();

    const readAll = screen.getByRole('button', { name: '모두 읽음' });
    await user.click(readAll);

    // 결과는 상태 영역으로 읽히고, 버튼이 비활성이 되므로 초점은 화면 제목으로 옮김
    expect(await screen.findByText(BUNCH_HOME_MESSAGES.readAllDone)).toHaveAttribute(
      'role',
      'status',
    );
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus();
    await waitFor(() => expect(readAll).toBeDisabled());
    expect(unreadOf(MOCK_BUNCH_ID)).toBe(0);
    expect(unreadOf(MOCK_SECOND_BUNCH_ID)).toBe(1);
    const after = await cards();
    after.forEach((card) =>
      expect(card).not.toHaveAccessibleName(expect.stringContaining('읽지 않음')),
    );
  });

  it('모두 읽음 뒤 다시 받기가 실패해도 받은 목록을 읽음으로 바꾸고 결과를 알린다', async () => {
    const user = userEvent.setup();
    renderList();
    await cards();
    server.use(http.get('/api/bunches/:bunchId/notifications', () => fail(500, 'X')));

    await user.click(screen.getByRole('button', { name: '모두 읽음' }));

    expect(await screen.findByText(BUNCH_HOME_MESSAGES.readAllDone)).toHaveAttribute(
      'role',
      'status',
    );
    const after = await cards();
    after.forEach((card) =>
      expect(card).not.toHaveAccessibleName(expect.stringContaining('읽지 않음')),
    );
    expect(toast).not.toHaveBeenCalled();
  });

  it('읽을 알림이 없으면 「모두 읽음」이 비활성이라 요청하지 않는다(기능명세 5.12.1)', async () => {
    mockDb.update((state) => ({
      ...state,
      notifications: state.notifications.map((item) => ({ ...item, readAt: item.createdAt })),
    }));
    const requests: string[] = [];
    onTestFinished(() => server.events.removeAllListeners());
    server.events.on('request:start', ({ request }) => {
      if (request.method === 'POST') requests.push(new URL(request.url).pathname);
    });
    const user = userEvent.setup();
    renderList();
    await cards();

    const readAll = await screen.findByRole('button', { name: '모두 읽음' });
    await waitFor(() => expect(readAll).toBeDisabled());
    await user.click(readAll);

    expect(requests).toEqual([]);
  });

  it('받는 중에는 경계의 상태 영역이 로딩을 알린다', async () => {
    renderList();

    expect(await screen.findByText(BUNCH_HOME_MESSAGES.notificationsLoading)).toHaveAttribute(
      'role',
      'status',
    );
  });

  it('알림이 하나도 없으면 없다고 알린다', async () => {
    mockDb.update((state) => ({ ...state, notifications: [] }));
    renderList();

    expect(await screen.findByText(BUNCH_HOME_MESSAGES.noNotifications)).toHaveAttribute(
      'role',
      'status',
    );
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('목록을 처음부터 못 받으면 다시 시도 화면을 보인다', async () => {
    server.use(http.get('/api/bunches/:bunchId/notifications', () => fail(500, 'X')));
    // 경계가 잡은 오류를 React가 console.error로 남길 때 happy-dom 요청 객체를 문자열로 바꾸다 실패해 막음
    vi.spyOn(console, 'error').mockImplementation(() => {});
    renderList();

    expect(await screen.findByRole('button', { name: '다시 시도' })).toBeInTheDocument();
  });

  it('뒤로 가기는 기록이 있으면 되돌아가고, 없으면 번치 홈으로 간다', async () => {
    const user = userEvent.setup();
    renderList();
    const length = vi.spyOn(window.history, 'length', 'get');

    length.mockReturnValue(1);
    await user.click(screen.getByRole('button', { name: '뒤로 가기' }));
    expect(replace).toHaveBeenCalledWith('/bunch');

    length.mockReturnValue(3);
    await user.click(screen.getByRole('button', { name: '뒤로 가기' }));
    expect(back).toHaveBeenCalledTimes(1);
    length.mockRestore();
  });
});
