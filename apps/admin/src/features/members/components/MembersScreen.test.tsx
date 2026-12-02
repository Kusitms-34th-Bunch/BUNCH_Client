import { QueryClientProvider } from '@tanstack/react-query';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '@/providers/queryClient';
import { removeSuspension, resetFakeBunches, resetFakeMembers } from '@/test/fakes/suspensions';
import { validateSuspensionsSearch } from '../search';
import { MembersScreen } from './MembersScreen';

// 실제 API 대신 테스트용 가짜 정지 대상 서버(같은 함수 모양)
vi.mock('@/api/suspensions/api', () => import('@/test/fakes/suspensions'));

// 표가 화면 맨 위(테스트 환경은 위치 0)에 있을 때 8행이 들어가는 창 높이: 57 + 8×49 + 7×12 + 98
const EIGHT_ROWS_HEIGHT = 631;
const setWindowHeight = (height: number) =>
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: height });

beforeEach(() => {
  resetFakeMembers();
  resetFakeBunches();
  setWindowHeight(EIGHT_ROWS_HEIGHT);
});
afterEach(cleanup);

// 실제 route와 같은 id(/_admin/members)로 만들어 getRouteApi가 같은 route를 찾게 함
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
  });

  it('전체에서는 해제된 행에 「MM.DD 해제」를 보이고 정렬에 해제 임박순이 없다', async () => {
    renderScreen('/members?page=3');
    await waitFor(() => expect(rowNames()).toHaveLength(4));
    expect(screen.getAllByText(/^\d{2}\.\d{2} 해제$/).length).toBeGreaterThan(0);
    // 해제 뒤 탈퇴한 회원은 「탈퇴한 회원」 + 회원 ID
    expect(screen.getByRole('button', { name: /^탈퇴한 회원 u_/ })).toBeInTheDocument();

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

    fireEvent.click(screen.getByRole('button', { name: '검색어 지우기' }));
    await waitFor(() => expect(router.state.location.search).toEqual({}));
    // 폼을 새로 그리지 않아 지운 뒤에도 입력창에 초점 유지
    expect(screen.getByRole('searchbox', { name: '닉네임 검색' })).toHaveFocus();
    await waitFor(() => expect(rowNames()).toHaveLength(8));
  });

  it('행을 누르면 정지 중 회원 상세를 열고 해제 확인 뒤 해제하면 Drawer를 닫고 정지 중 목록에서 뺀다', async () => {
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
    await waitFor(() => expect(screen.queryByRole('button', { name: '야르렁' })).toBeNull());
    await waitFor(() => expect(screen.getByRole('tab', { name: /회원/ })).toHaveTextContent('12'));
    // 연 행이 목록에서 빠졌으니 초점은 건수 요약으로(문서 처음으로 떨어지지 않게)
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByText('전체').parentElement),
    );
  });

  it('보는 사이 이미 해제된 회원(409)이면 확인창만 닫고 다시 받은 상세에는 해제 버튼이 없다', async () => {
    renderScreen('/members?status=suspended');
    fireEvent.click(await screen.findByRole('button', { name: '야르렁' }));
    const dialog = await screen.findByRole('dialog', { name: '야르렁' });
    fireEvent.click(await within(dialog).findByRole('button', { name: '이용 정지 해제' }));
    const confirm = await screen.findByRole('alertdialog', {
      name: '야르렁 님의 이용 정지를 해제할까요?',
    });
    // 다른 관리자가 먼저 해제함
    await removeSuspension('u_10293');
    fireEvent.click(within(confirm).getByRole('button', { name: '해제하기' }));

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), { timeout: 3000 });
    expect(screen.getByRole('dialog', { name: '야르렁' })).toBeInTheDocument();
    await waitFor(
      () => expect(within(dialog).queryByRole('button', { name: '이용 정지 해제' })).toBeNull(),
      { timeout: 3000 },
    );
  });

  it('해제 요청 중에는 취소·Esc로 닫히지 않고 성공하면 Drawer까지 닫는다', async () => {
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

  it('창 높이에 맞춰 한 페이지 행 수를 정하고 창을 키우면 보던 회원이 든 페이지로 옮긴다', async () => {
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
  });

  it('창을 줄여도 보던 회원이 든 페이지를 지킨다', async () => {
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
  });

  it('검색하지 않은 입력을 지우면 보던 페이지를 유지한다', async () => {
    const router = renderScreen('/members?status=suspended&page=2');
    await waitFor(() => expect(rowNames()).toHaveLength(5));

    fireEvent.change(screen.getByRole('searchbox', { name: '닉네임 검색' }), {
      target: { value: '수' },
    });
    fireEvent.click(screen.getByRole('button', { name: '검색어 지우기' }));

    expect(router.state.location.search).toEqual({ status: 'suspended', page: 2 });
  });

  it('검색 확인 중에 지우면 끝난 검색 결과를 반영하지 않는다', async () => {
    const router = renderScreen();
    await screen.findByRole('button', { name: '야르렁' });
    const input = screen.getByRole('searchbox', { name: '닉네임 검색' });

    fireEvent.change(input, { target: { value: '수아' } });
    fireEvent.click(screen.getByRole('button', { name: '검색' }));
    fireEvent.click(screen.getByRole('button', { name: '검색어 지우기' }));

    // 확인 요청(400ms)이 끝난 뒤에도 지운 상태 그대로
    await new Promise((resolve) => setTimeout(resolve, 600));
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
    expect(decodeURIComponent(first?.getAttribute('href') ?? '')).toMatch(
      /^\/reports\?report="\d+"$/,
    );
  });

  it('주소로 열 번치와 신고 내역을 받으면 그 번치의 번들 신고 내역을 열고 주소에서는 지운다', async () => {
    const router = renderScreen('/members?tab=bunches&open=b_2041&view=reports');

    const dialog = await screen.findByRole('dialog', { name: '번들 신고 내역' });
    // 그 번치(b_2041 빵순이들)의 신고 내역
    expect(await within(dialog).findByText('빵순이들')).toBeInTheDocument();
    expect(within(dialog).getByText(/번치 ID b_2041/)).toBeInTheDocument();
    await waitFor(() => expect(router.state.location.search).toEqual({ tab: 'bunches' }));
  });
});
