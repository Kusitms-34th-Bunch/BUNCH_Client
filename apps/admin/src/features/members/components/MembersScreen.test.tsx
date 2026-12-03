import { QueryClientProvider } from '@tanstack/react-query';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '@/providers/queryClient';
import { fail, installFetchServer, type FetchServer } from '@/test/fetchServer';
import {
  bunchDetail,
  bunchList,
  memberDetail,
  memberList,
  receivedReport,
  receivedReportList,
  releasedBunch,
  releasedMember,
  releasedMemberDetail,
  serverBunch,
  serverMember,
} from '@/test/fixtures/suspensions';
import { validateSuspensionsSearch } from '../search';
import { MembersScreen } from './MembersScreen';

// 표가 화면 맨 위(테스트 환경은 위치 0)에 있을 때 8행이 들어가는 창 높이: 57 + 8×49 + 7×12 + 98
const EIGHT_ROWS_HEIGHT = 631;
const setWindowHeight = (height: number) =>
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: height });

// 정지 중 13명(야르렁이 최신), 해제된 7명(마지막은 해제 뒤 탈퇴)
const SUSPENDED = [
  '야르렁',
  '광고왕',
  '수아',
  '은지',
  '도윤',
  '하준',
  '서연',
  '태오',
  '경진',
  '지아',
  '은우',
  '민수',
  '소희',
].map((nickname, index) => serverMember(10293 + index, nickname));
const RELEASED = [
  ...['하람', '지우', '예린', '시우', '유나', '건우'].map((nickname, index) =>
    releasedMember(10306 + index, nickname),
  ),
  releasedMember(10312, '다은', { accountStatus: 'WITHDRAWN' }),
];
const GUNWOO_ID = 10311;
const SUA = SUSPENDED[2] ?? serverMember(10295, '수아');

// 지금 상태 필터 기준 탭 건수
const TAB_COUNTS: Record<string, { members: number; bunches: number }> = {
  ALL: { members: 20, bunches: 5 },
  SUSPENDED: { members: 13, bunches: 3 },
  RELEASED: { members: 7, bunches: 2 },
};
// 8행 기준 1페이지 응답(전체는 정지 중이 최신이라 앞 8명)
const MEMBER_PAGES: Record<string, ReturnType<typeof memberList>> = {
  ALL: memberList(SUSPENDED.slice(0, 8), 20),
  SUSPENDED: memberList(SUSPENDED.slice(0, 8), 13),
  RELEASED: memberList(RELEASED, 7),
};

const BUNCHES_SUSPENDED = [
  serverBunch(2041, '빵순이들'),
  serverBunch(2042, '성수러버'),
  serverBunch(2043, '광고번치24'),
];
const BUNCHES_RELEASED = [releasedBunch(2044, '여행가조'), releasedBunch(2045, '주말산책')];
const BUNCH_PAGES: Record<string, ReturnType<typeof bunchList>> = {
  ALL: bunchList([...BUNCHES_SUSPENDED, ...BUNCHES_RELEASED]),
  SUSPENDED: bunchList(BUNCHES_SUSPENDED),
  RELEASED: bunchList(BUNCHES_RELEASED),
};

type Query = Record<string, string>;

// 탭 건수(1행 요청)와 목록이 같은 경로라 1행 요청만 건수 응답으로
const membersReply =
  (list: (query: Query) => unknown) =>
  ({ searchParams }: { searchParams: Query }) =>
    searchParams.size === '1'
      ? memberList([], 0, TAB_COUNTS[searchParams.status ?? ''])
      : list(searchParams);

// 검색어 「수아」만 결과가 있음
const defaultMembers = (query: Query) => {
  if (query.query === '수아') return memberList([SUA]);
  if (query.query !== undefined) return memberList([]);
  return MEMBER_PAGES[query.status ?? ''];
};

const MEMBER_DETAILS: Record<string, unknown> = {
  10293: memberDetail(10293, '야르렁'),
  [GUNWOO_ID]: releasedMemberDetail(GUNWOO_ID, '건우'),
};
const YARRUNG_RELEASED = releasedMemberDetail(10293, '야르렁');

let server: FetchServer;

beforeEach(() => {
  setWindowHeight(EIGHT_ROWS_HEIGHT);
  server = installFetchServer();
  server.on('GET', 'v1/admin/members', membersReply(defaultMembers));
  server.on(
    'GET',
    'v1/admin/bunches',
    ({ searchParams }) => BUNCH_PAGES[searchParams.status ?? ''],
  );
  server.on(
    'GET',
    'v1/admin/members/:id',
    ({ params }) => MEMBER_DETAILS[params.id ?? ''] ?? fail(404, 'MEMBER_NOT_FOUND'),
  );
  server.on('GET', 'v1/admin/bunches/:id', ({ params }) =>
    params.id === '2041' ? bunchDetail(2041, '빵순이들') : fail(404, 'BUNCH_NOT_FOUND'),
  );
  server.on('GET', 'v1/admin/members/:id/reports', () =>
    receivedReportList([receivedReport(1029), receivedReport(1032, { status: 'RECEIVED' })], {
      statusCounts: { RECEIVED: 1, REVIEWING: 1 },
    }),
  );
  server.on('GET', 'v1/admin/bunches/:id/reports', () =>
    receivedReportList([receivedReport(1030, { type: 'BUNDLE' })]),
  );
});
afterEach(() => {
  cleanup();
  expect(server.unhandled).toEqual([]);
  vi.unstubAllGlobals();
});

// 목록 요청(탭 건수 요청 제외)의 query
const listQueries = (path: 'v1/admin/members' | 'v1/admin/bunches') =>
  server
    .callsTo('GET', path)
    .map((call) => call.searchParams)
    .filter((query) => query.size !== '1');

// 실제 route와 같은 id(/_admin/members)로 만들어 getRouteApi가 같은 route를 찾게 함
// 검색 확인처럼 화면 밖에서 받는 요청이 끝났는지 볼 때 씀
let activeClient: ReturnType<typeof createQueryClient>;
const renderScreen = (path = '/members') => {
  const rootRoute = createRootRoute({ component: Outlet });
  const adminRoute = createRoute({
    getParentRoute: () => rootRoute,
    id: '_admin',
    component: Outlet,
  });
  const membersRoute = createRoute({
    getParentRoute: () => adminRoute,
    path: 'members',
    validateSearch: validateSuspensionsSearch,
    component: MembersScreen,
  });
  const router = createRouter({
    routeTree: rootRoute.addChildren([adminRoute.addChildren([membersRoute])]),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  const queryClient = createQueryClient({ queries: { retry: false } });
  activeClient = queryClient;
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
};

const table = () => screen.getByRole('table', { name: /^정지 (회원|번치) 목록$/ });
const rowNames = () =>
  within(table())
    .queryAllByRole('button')
    .map((button) => button.textContent);

describe('MembersScreen', () => {
  it('처음에는 회원 탭·전체 최신순 목록과 탭 건수·전체 건수를 보여 준다', async () => {
    renderScreen();

    expect(await screen.findByRole('button', { name: '야르렁' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /회원/ })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('combobox', { name: '정지 상태' })).toHaveTextContent('전체');
    await waitFor(() => expect(screen.getByRole('tab', { name: /회원/ })).toHaveTextContent('20'));
    expect(screen.getByRole('tab', { name: /번치/ })).toHaveTextContent('5');
    expect(screen.getByText('20개')).toBeInTheDocument();
    expect(rowNames()[0]).toBe('야르렁');
    expect(rowNames()).toHaveLength(8);
    expect(screen.getByRole('columnheader', { name: '해제 예정' })).toBeInTheDocument();
    expect(listQueries('v1/admin/members')).toEqual([
      { status: 'ALL', sort: 'LATEST', page: '1', size: '8' },
    ]);
  });

  it('상태를 해제됨으로 바꾸면 URL에 남기고 해제된 회원과 해제일 열을 보여 준다', async () => {
    const router = renderScreen();
    await screen.findByRole('button', { name: '야르렁' });

    const user = userEvent.setup();
    await user.click(screen.getByRole('combobox', { name: '정지 상태' }));
    await user.click(await screen.findByRole('option', { name: '해제됨' }));

    await waitFor(() => expect(router.state.location.search).toEqual({ status: 'released' }));
    await waitFor(() => expect(screen.getByText('7개')).toBeInTheDocument());
    expect(screen.getByRole('columnheader', { name: '해제일' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '야르렁' })).toBeNull();
    expect(listQueries('v1/admin/members')).toContainEqual({
      status: 'RELEASED',
      sort: 'LATEST',
      page: '1',
      size: '8',
    });
  });

  it('전체에서는 해제된 행에 「MM.DD 해제」를 보이고 정렬에 해제 임박순이 없다', async () => {
    // 20명 중 마지막 4명(해제됨, 마지막은 해제 뒤 탈퇴)
    server.on(
      'GET',
      'v1/admin/members',
      membersReply((query) =>
        query.page === '3' ? memberList(RELEASED.slice(3), 20) : defaultMembers(query),
      ),
    );
    renderScreen('/members?page=3');
    await waitFor(() => expect(rowNames()).toHaveLength(4));
    expect(listQueries('v1/admin/members')[0]).toMatchObject({ status: 'ALL', page: '3' });
    expect(screen.getAllByText(/^\d{2}\.\d{2} 해제$/).length).toBeGreaterThan(0);
    // 해제 뒤 탈퇴한 회원은 「탈퇴한 회원」 + 회원 ID
    expect(screen.getByRole('button', { name: '탈퇴한 회원 10312' })).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('combobox', { name: '정렬' }));
    expect(await screen.findByRole('option', { name: '최신순' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: '해제 임박순' })).toBeNull();
  });

  it('탭을 바꾸면 상태 필터를 전체로 되돌린다', async () => {
    const router = renderScreen('/members?status=released');
    await screen.findByRole('button', { name: '건우' });

    fireEvent.click(screen.getByRole('tab', { name: /번치/ }));

    await waitFor(() => expect(router.state.location.search).toEqual({ tab: 'bunches' }));
    await waitFor(() =>
      expect(listQueries('v1/admin/bunches')[0]).toMatchObject({ status: 'ALL' }),
    );
  });

  it('번치 탭으로 바꾸면 URL에 남기고 정지 번치 목록과 번치 검색창을 보여 준다', async () => {
    const router = renderScreen();
    await screen.findByRole('button', { name: '야르렁' });

    fireEvent.click(screen.getByRole('tab', { name: /번치/ }));

    await waitFor(() => expect(router.state.location.search).toEqual({ tab: 'bunches' }));
    expect(await screen.findByRole('button', { name: '빵순이들' })).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: '번치 이름 검색' })).toHaveAttribute(
      'placeholder',
      '번치 이름을 검색해주세요.',
    );
    expect(screen.getByRole('columnheader', { name: '관리자' })).toBeInTheDocument();
  });

  it('검색 결과가 없으면 문구를 보이고 목록은 그대로 두며 검색어를 고치면 문구를 지운다', async () => {
    const router = renderScreen();
    await screen.findByRole('button', { name: '야르렁' });
    const input = screen.getByRole('searchbox', { name: '닉네임 검색' });

    fireEvent.change(input, { target: { value: '없는회원' } });
    fireEvent.click(screen.getByRole('button', { name: '검색' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '검색 결과가 없어요. 다시 확인해주세요.',
    );
    expect(listQueries('v1/admin/members')).toContainEqual(
      expect.objectContaining({ query: '없는회원', page: '1' }),
    );
    expect(screen.getByRole('button', { name: '검색' })).toBeDisabled();
    expect(router.state.location.search).toEqual({});
    expect(screen.getByRole('button', { name: '야르렁' })).toBeInTheDocument();

    fireEvent.change(input, { target: { value: '수아' } });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('button', { name: '검색' })).toBeEnabled();
  });

  it('검색하면 URL에 검색어를 남기고 지우기 버튼으로 검색 전 목록으로 돌아간다', async () => {
    const router = renderScreen();
    await screen.findByRole('button', { name: '야르렁' });

    fireEvent.change(screen.getByRole('searchbox', { name: '닉네임 검색' }), {
      target: { value: '수아' },
    });
    fireEvent.click(screen.getByRole('button', { name: '검색' }));

    await waitFor(() => expect(router.state.location.search).toEqual({ q: '수아' }));
    await waitFor(() => expect(rowNames()).toEqual(['수아']));
    expect(listQueries('v1/admin/members')).toContainEqual(
      expect.objectContaining({ query: '수아' }),
    );

    fireEvent.click(screen.getByRole('button', { name: '검색어 지우기' }));
    await waitFor(() => expect(router.state.location.search).toEqual({}));
    // 폼을 새로 그리지 않아 지운 뒤에도 입력창에 초점 유지
    expect(screen.getByRole('searchbox', { name: '닉네임 검색' })).toHaveFocus();
    await waitFor(() => expect(rowNames()).toHaveLength(8));
  });

  it('행을 누르면 정지 중 회원 상세를 열고 해제 확인 뒤 해제하면 Drawer를 닫고 정지 중 목록에서 뺀다', async () => {
    let released = false;
    server.on('POST', 'v1/admin/members/:id/suspension/release', () => {
      released = true;
      return null;
    });
    server.on('GET', 'v1/admin/members/:id', () =>
      released ? YARRUNG_RELEASED : memberDetail(10293, '야르렁'),
    );
    // 해제 뒤에는 야르렁이 빠진 목록과 줄어든 건수
    server.on('GET', 'v1/admin/members', ({ searchParams }) =>
      searchParams.size === '1'
        ? memberList([], 0, { members: released ? 12 : 13, bunches: 3 })
        : released
          ? memberList(SUSPENDED.slice(1, 9), 12)
          : MEMBER_PAGES.SUSPENDED,
    );
    renderScreen('/members?status=suspended');
    fireEvent.click(await screen.findByRole('button', { name: '야르렁' }));

    const dialog = await screen.findByRole('dialog', { name: '야르렁' });
    expect(
      await within(dialog).findByText('정지・2026.11.01 - 2026.11.30 (30일)'),
    ).toBeInTheDocument();
    expect(within(dialog).getByText('사유 | 괴롭힘・욕설')).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: '이용 정지 해제' }));
    const confirm = await screen.findByRole('alertdialog', {
      name: '야르렁 님의 이용 정지를 해제할까요?',
    });
    fireEvent.click(within(confirm).getByRole('button', { name: '해제하기' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), { timeout: 3000 });
    expect(server.callsTo('POST', 'v1/admin/members/10293/suspension/release')).toHaveLength(1);
    await waitFor(() => expect(screen.queryByRole('button', { name: '야르렁' })).toBeNull());
    await waitFor(() => expect(screen.getByRole('tab', { name: /회원/ })).toHaveTextContent('12'));
    // 연 행이 목록에서 빠졌으니 초점은 건수 요약으로(문서 처음으로 떨어지지 않게)
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByText('전체').parentElement),
    );
  });

  it('보는 사이 이미 해제된 회원(409)이면 확인창만 닫고 다시 받은 상세에는 해제 버튼이 없다', async () => {
    let releasedElsewhere = false;
    server.on('POST', 'v1/admin/members/:id/suspension/release', () => fail(409, 'ADMIN_002'));
    server.on('GET', 'v1/admin/members/:id', () =>
      releasedElsewhere ? YARRUNG_RELEASED : memberDetail(10293, '야르렁'),
    );
    renderScreen('/members?status=suspended');
    fireEvent.click(await screen.findByRole('button', { name: '야르렁' }));
    const dialog = await screen.findByRole('dialog', { name: '야르렁' });
    fireEvent.click(await within(dialog).findByRole('button', { name: '이용 정지 해제' }));
    const confirm = await screen.findByRole('alertdialog', {
      name: '야르렁 님의 이용 정지를 해제할까요?',
    });
    // 다른 관리자가 먼저 해제함
    releasedElsewhere = true;
    fireEvent.click(within(confirm).getByRole('button', { name: '해제하기' }));

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), { timeout: 3000 });
    expect(screen.getByRole('dialog', { name: '야르렁' })).toBeInTheDocument();
    await waitFor(
      () => expect(within(dialog).queryByRole('button', { name: '이용 정지 해제' })).toBeNull(),
      { timeout: 3000 },
    );
  });

  it('해제 요청 중에는 취소·Esc로 닫히지 않고 성공하면 Drawer까지 닫는다', async () => {
    let finishRelease: () => void = () => {};
    server.on(
      'POST',
      'v1/admin/members/:id/suspension/release',
      () =>
        new Promise((resolve) => {
          finishRelease = () => resolve(null);
        }),
    );
    renderScreen();
    fireEvent.click(await screen.findByRole('button', { name: '야르렁' }));
    const dialog = await screen.findByRole('dialog', { name: '야르렁' });
    fireEvent.click(await within(dialog).findByRole('button', { name: '이용 정지 해제' }));
    const confirm = await screen.findByRole('alertdialog');
    fireEvent.click(within(confirm).getByRole('button', { name: '해제하기' }));

    await waitFor(() =>
      expect(within(confirm).getByRole('button', { name: '취소' })).toBeDisabled(),
    );
    fireEvent.keyDown(confirm, { key: 'Escape' });
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    // 확인창 뒤 Drawer는 화면 읽기에서 숨겨져 있어 역할 대신 DOM으로 확인
    expect(dialog).toBeInTheDocument();

    act(() => finishRelease());
    await waitFor(() => expect(document.querySelector('[role=dialog]')).toBeNull(), {
      timeout: 3000,
    });
  });

  it('해제 확인창에서 취소하면 상태를 그대로 둔다', async () => {
    renderScreen();
    fireEvent.click(await screen.findByRole('button', { name: '야르렁' }));
    const dialog = await screen.findByRole('dialog', { name: '야르렁' });
    fireEvent.click(await within(dialog).findByRole('button', { name: '이용 정지 해제' }));

    const confirm = await screen.findByRole('alertdialog');
    fireEvent.click(within(confirm).getByRole('button', { name: '취소' }));

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(screen.getByRole('dialog', { name: '야르렁' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: '이용 정지 해제' })).toBeInTheDocument();
    expect(server.callsTo('POST', 'v1/admin/members/:id/suspension/release')).toEqual([]);
  });

  it('해제된 회원 상세에는 이력과 마지막 정지를 보이고 해제 버튼이 없다', async () => {
    renderScreen('/members?status=released');
    fireEvent.click(await screen.findByRole('button', { name: '건우' }));

    const dialog = await screen.findByRole('dialog', { name: '건우' });
    expect(await within(dialog).findByText('정상・이용 정지 이력 1회')).toBeInTheDocument();
    expect(within(dialog).getByText(/^마지막 정지 \| /)).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: '이용 정지 해제' })).toBeNull();
  });

  it('번치 상세에서 번치 이용 정지를 해제할 수 있다', async () => {
    let released = false;
    server.on('POST', 'v1/admin/bunches/:id/suspension/release', () => {
      released = true;
      return null;
    });
    server.on('GET', 'v1/admin/bunches', () =>
      bunchList(released ? BUNCHES_SUSPENDED.slice(1) : BUNCHES_SUSPENDED),
    );
    renderScreen('/members?tab=bunches&status=suspended');
    fireEvent.click(await screen.findByRole('button', { name: '빵순이들' }));

    const dialog = await screen.findByRole('dialog', { name: '빵순이들' });
    expect(await within(dialog).findByText('사유 | 스팸 (번들 누적 신고 3회)')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: '번치 이용 정지 해제' }));
    const confirm = await screen.findByRole('alertdialog', {
      name: '빵순이들 번치의 이용 정지를 해제할까요?',
    });
    fireEvent.click(within(confirm).getByRole('button', { name: '해제하기' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), { timeout: 3000 });
    expect(server.callsTo('POST', 'v1/admin/bunches/2041/suspension/release')).toHaveLength(1);
    await waitFor(() => expect(screen.queryByRole('button', { name: '빵순이들' })).toBeNull());
  });

  it('상세에서 신고 목록 보기를 누르면 신고 내역으로 바뀌고 뒤로 가면 상세로 돌아온다', async () => {
    renderScreen();
    fireEvent.click(await screen.findByRole('button', { name: '야르렁' }));
    const dialog = await screen.findByRole('dialog', { name: '야르렁' });

    fireEvent.click(await within(dialog).findByRole('button', { name: '신고 목록 보기' }));

    expect(await screen.findByRole('dialog', { name: '신고 내역' })).toBeInTheDocument();
    expect(screen.getByRole('list', { name: '신고 목록' })).toBeInTheDocument();
    // 처리 상태: 전체 / 접수 / 검토 중 / 조치 / 기각(기능명세 9.2.5 로직 3)
    const user = userEvent.setup();
    await user.click(screen.getByRole('combobox', { name: '처리 상태' }));
    expect(await screen.findByRole('option', { name: /^접수/ })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /^검토 중/ })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    fireEvent.click(screen.getByRole('button', { name: '상세로' }));
    expect(await screen.findByRole('dialog', { name: '야르렁' })).toBeInTheDocument();
  });

  it('신고 내역 끝이 보이면 받은 커서로 다음 묶음을 이어 받아 뒤에 붙인다', async () => {
    // 끝 표시가 보이는 순간을 테스트에서 직접 일으킴
    const observer = { show: () => {} };
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
          observer.show = () => callback([{ isIntersecting: true }]);
        }
        observe() {}
        disconnect() {}
      },
    );
    server.on('GET', 'v1/admin/members/:id/reports', ({ searchParams }) =>
      searchParams.cursor === 'next-1'
        ? receivedReportList([receivedReport(1041, { content: '"두 번째 묶음"' })], {
            statusCounts: { REVIEWING: 2 },
          })
        : receivedReportList([receivedReport(1029)], {
            statusCounts: { REVIEWING: 2 },
            nextCursor: 'next-1',
          }),
    );
    renderScreen();
    fireEvent.click(await screen.findByRole('button', { name: '야르렁' }));
    const dialog = await screen.findByRole('dialog', { name: '야르렁' });
    fireEvent.click(await within(dialog).findByRole('button', { name: '신고 목록 보기' }));

    const list = await screen.findByRole('list', { name: '신고 목록' });
    expect(await within(list).findAllByRole('link')).toHaveLength(1);
    act(() => observer.show());

    expect(await within(list).findByText('"두 번째 묶음"')).toBeInTheDocument();
    expect(within(list).getAllByRole('link')).toHaveLength(2);
    expect(
      server.callsTo('GET', 'v1/admin/members/:id/reports').map((call) => call.searchParams),
    ).toEqual([{ size: '50' }, { size: '50', cursor: 'next-1' }]);
  });

  it('신고 내역 다음 묶음을 받지 못하면 「다시 시도」로 이어 받는다', async () => {
    const observer = { show: () => {} };
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
          observer.show = () => callback([{ isIntersecting: true }]);
        }
        observe() {}
        disconnect() {}
      },
    );
    let failing = true;
    server.on('GET', 'v1/admin/members/:id/reports', ({ searchParams }) => {
      if (searchParams.cursor !== 'next-1') {
        return receivedReportList([receivedReport(1029)], {
          statusCounts: { REVIEWING: 2 },
          nextCursor: 'next-1',
        });
      }
      return failing
        ? fail(500, 'SERVER_ERROR')
        : receivedReportList([receivedReport(1041, { content: '"두 번째 묶음"' })], {
            statusCounts: { REVIEWING: 2 },
          });
    });
    renderScreen();
    fireEvent.click(await screen.findByRole('button', { name: '야르렁' }));
    const dialog = await screen.findByRole('dialog', { name: '야르렁' });
    fireEvent.click(await within(dialog).findByRole('button', { name: '신고 목록 보기' }));
    const list = await screen.findByRole('list', { name: '신고 목록' });
    expect(await within(list).findAllByRole('link')).toHaveLength(1);
    act(() => observer.show());

    const retry = await within(dialog).findByRole('button', { name: '다시 시도' });
    failing = false;
    fireEvent.click(retry);

    expect(await within(list).findByText('"두 번째 묶음"')).toBeInTheDocument();
  });

  it('창 높이에 맞춰 한 페이지 행 수를 정하고 창을 키우면 보던 회원이 든 페이지로 옮긴다', async () => {
    // 「페이지/행 수」별 정지 중 응답
    const pages: Record<string, typeof SUSPENDED> = {
      '2/8': SUSPENDED.slice(8),
      '1/12': SUSPENDED.slice(0, 12),
      '2/12': SUSPENDED.slice(12),
    };
    server.on(
      'GET',
      'v1/admin/members',
      membersReply((query) => memberList(pages[`${query.page}/${query.size}`] ?? [], 13)),
    );
    const router = renderScreen('/members?status=suspended&page=2');
    // 8행 기준 2페이지: 13명 중 9~13번째
    await waitFor(() => expect(rowNames()).toHaveLength(5));
    const firstOnPage = rowNames()[0];

    // 12행이 들어가는 높이: 57 + 12×49 + 11×12 + 98
    setWindowHeight(875);
    fireEvent(window, new Event('resize'));

    // 9번째 회원은 12행 기준 1페이지
    await waitFor(() => expect(router.state.location.search).toEqual({ status: 'suspended' }));
    await waitFor(() => expect(rowNames()).toHaveLength(12));
    expect(rowNames()).toContain(firstOnPage);
    expect(listQueries('v1/admin/members')).toContainEqual(
      expect.objectContaining({ status: 'SUSPENDED', page: '1', size: '12' }),
    );
  });

  it('창을 줄여도 보던 회원이 든 페이지를 지킨다', async () => {
    const pages: Record<string, typeof SUSPENDED> = {
      '2/12': SUSPENDED.slice(12),
      '4/4': SUSPENDED.slice(12),
    };
    server.on(
      'GET',
      'v1/admin/members',
      membersReply((query) => memberList(pages[`${query.page}/${query.size}`] ?? [], 13)),
    );
    // 12행 기준 2페이지: 13명 중 13번째 한 명
    setWindowHeight(875);
    const router = renderScreen('/members?status=suspended&page=2');
    await waitFor(() => expect(rowNames()).toHaveLength(1));
    const firstOnPage = rowNames()[0];

    // 최소 4행 높이로 줄이면 13번째는 4행 기준 4페이지
    setWindowHeight(400);
    fireEvent(window, new Event('resize'));

    await waitFor(() =>
      expect(router.state.location.search).toEqual({ status: 'suspended', page: 4 }),
    );
    await waitFor(() => expect(rowNames()).toEqual([firstOnPage]));
    expect(listQueries('v1/admin/members')).toContainEqual(
      expect.objectContaining({ page: '4', size: '4' }),
    );
  });

  it('검색하지 않은 입력을 지우면 보던 페이지를 유지한다', async () => {
    server.on(
      'GET',
      'v1/admin/members',
      membersReply(() => memberList(SUSPENDED.slice(8), 13)),
    );
    const router = renderScreen('/members?status=suspended&page=2');
    await waitFor(() => expect(rowNames()).toHaveLength(5));

    fireEvent.change(screen.getByRole('searchbox', { name: '닉네임 검색' }), {
      target: { value: '수' },
    });
    fireEvent.click(screen.getByRole('button', { name: '검색어 지우기' }));

    expect(router.state.location.search).toEqual({ status: 'suspended', page: 2 });
  });

  it('검색 확인 중에 지우면 끝난 검색 결과를 반영하지 않는다', async () => {
    let answerSearch: () => void = () => {};
    server.on(
      'GET',
      'v1/admin/members',
      membersReply((query) =>
        query.query === '수아'
          ? new Promise((resolve) => {
              answerSearch = () => resolve(memberList([SUA]));
            })
          : defaultMembers(query),
      ),
    );
    const router = renderScreen();
    await screen.findByRole('button', { name: '야르렁' });
    const input = screen.getByRole('searchbox', { name: '닉네임 검색' });

    fireEvent.change(input, { target: { value: '수아' } });
    fireEvent.click(screen.getByRole('button', { name: '검색' }));
    fireEvent.click(screen.getByRole('button', { name: '검색어 지우기' }));

    // 확인 요청이 끝난 뒤에도 지운 상태 그대로
    await waitFor(() =>
      expect(listQueries('v1/admin/members')).toContainEqual(
        expect.objectContaining({ query: '수아' }),
      ),
    );
    act(() => answerSearch());
    // 확인 요청 처리가 끝날 때까지 기다린 뒤 검사(고정 대기 대신)
    await waitFor(() => expect(activeClient.isFetching()).toBe(0));
    expect(router.state.location.search).toEqual({});
    expect(input).toHaveValue('');
  });

  it('신고 내역 카드는 신고 조회 및 처리의 그 신고 상세로 가는 링크다', async () => {
    renderScreen();
    fireEvent.click(await screen.findByRole('button', { name: '야르렁' }));
    const dialog = await screen.findByRole('dialog', { name: '야르렁' });
    fireEvent.click(await within(dialog).findByRole('button', { name: '신고 목록 보기' }));

    const list = await screen.findByRole('list', { name: '신고 목록' });
    const [first] = await within(list).findAllByRole('link');
    // 라우터는 숫자처럼 보이는 문자열을 따옴표로 감싸 씀(?report="1029", 들어올 때 다시 문자열로 읽음)
    expect(decodeURIComponent(first?.getAttribute('href') ?? '')).toBe('/reports?report="1029"');
  });

  it('주소로 열 번치와 신고 내역을 받으면 그 번치의 번들 신고 내역을 열고 주소에서는 지운다', async () => {
    const router = renderScreen('/members?tab=bunches&open=2041&view=reports');

    const dialog = await screen.findByRole('dialog', { name: '번들 신고 내역' });
    // 그 번치(2041 빵순이들)의 신고 내역
    expect(await within(dialog).findByText('빵순이들')).toBeInTheDocument();
    expect(within(dialog).getByText(/번치 ID 2041/)).toBeInTheDocument();
    await waitFor(() => expect(router.state.location.search).toEqual({ tab: 'bunches' }));
    expect(server.callsTo('GET', 'v1/admin/bunches/2041/reports')).not.toHaveLength(0);
  });

  it('정지 이력이 없어 번치 상세가 없어도 주소로 열면 응답의 번치 요약으로 번들 신고 내역을 연다', async () => {
    server.on('GET', 'v1/admin/bunches/:id/reports', () =>
      receivedReportList([receivedReport(1030, { type: 'BUNDLE' })], {
        bunch: {
          bunchId: 3100,
          name: '퇴근런클럽',
          status: 'NORMAL',
          deleted: false,
          adminNickname: '하람',
          memberCount: 4,
        },
      }),
    );
    renderScreen('/members?tab=bunches&open=3100&view=reports');

    const dialog = await screen.findByRole('dialog', { name: '번들 신고 내역' });
    expect(await within(dialog).findByText('퇴근런클럽')).toBeInTheDocument();
    expect(within(dialog).getByText('번치 ID 3100 ・ 관리자 하람 ・ 멤버 4명')).toBeInTheDocument();
    expect(within(dialog).getByText('정상')).toBeInTheDocument();
    expect(server.callsTo('GET', 'v1/admin/bunches/3100')).not.toHaveLength(0);
    // 상세가 없어(404) 돌아갈 곳이 없으니 「상세로」를 두지 않음
    await waitFor(() =>
      expect(within(dialog).queryByRole('button', { name: '상세로' })).toBeNull(),
    );
  });

  it('목록을 받지 못하면 「다시 시도」로 다시 받는다', async () => {
    let failing = true;
    server.on('GET', 'v1/admin/members', (call) =>
      failing ? fail(500, 'SERVER_ERROR') : membersReply(defaultMembers)(call),
    );
    renderScreen();

    const retry = await screen.findByRole('button', { name: '다시 시도' }, { timeout: 3000 });
    failing = false;
    fireEvent.click(retry);

    expect(await screen.findByRole('button', { name: '야르렁' })).toBeInTheDocument();
  });
});
