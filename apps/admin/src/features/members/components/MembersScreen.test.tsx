import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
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
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resetFakeMembers } from '@/api/members';
import { validateMembersSearch } from '../search';
import { MembersScreen } from './MembersScreen';

// 표가 화면 맨 위(테스트 환경은 위치 0)에 있을 때 8행이 들어가는 창 높이: 57 + 8×49 + 7×12 + 98
const EIGHT_ROWS_HEIGHT = 631;
const setWindowHeight = (height: number) =>
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: height });

beforeEach(() => {
  resetFakeMembers();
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
    validateSearch: validateMembersSearch,
    component: MembersScreen,
  });
  const router = createRouter({
    routeTree: rootRoute.addChildren([adminRoute.addChildren([membersRoute])]),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
};

const table = () => screen.getByRole('table', { name: '회원 신고 목록' });
const rowNames = () =>
  within(table())
    .queryAllByRole('button')
    .map((button) => button.textContent);

describe('MembersScreen', () => {
  it('처음에는 접수 탭 최신순 목록과 탭별 건수·전체 건수를 보여 준다', async () => {
    renderScreen();

    expect(await screen.findByRole('button', { name: '빵돌이' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /접수/ })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('13개')).toBeInTheDocument();
    expect(rowNames()[0]).toBe('빵돌이');
    expect(rowNames()).toHaveLength(8);
  });

  it('탭을 바꾸면 URL에 남기고 그 상태의 회원만 보여 준다', async () => {
    const router = renderScreen();
    await screen.findByRole('button', { name: '빵돌이' });

    fireEvent.click(screen.getByRole('tab', { name: /검토 중/ }));

    await waitFor(() => expect(router.state.location.search).toEqual({ tab: 'reviewing' }));
    expect(await screen.findByRole('button', { name: '지아' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '빵돌이' })).toBeNull();
  });

  it('검색 결과가 없으면 문구를 보이고 목록은 그대로 두며 검색어를 고치면 문구를 지운다', async () => {
    const router = renderScreen();
    await screen.findByRole('button', { name: '빵돌이' });
    const input = screen.getByRole('searchbox', { name: '닉네임 검색' });

    fireEvent.change(input, { target: { value: '없는회원' } });
    fireEvent.click(screen.getByRole('button', { name: '검색' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '검색 결과가 없어요. 다시 확인해 주세요.',
    );
    expect(screen.getByRole('button', { name: '검색' })).toBeDisabled();
    expect(router.state.location.search).toEqual({});
    expect(screen.getByRole('button', { name: '빵돌이' })).toBeInTheDocument();

    fireEvent.change(input, { target: { value: '경진' } });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('button', { name: '검색' })).toBeEnabled();
  });

  it('검색하면 URL에 검색어를 남기고 지우기 버튼으로 검색 전 목록으로 돌아간다', async () => {
    const router = renderScreen();
    await screen.findByRole('button', { name: '빵돌이' });

    fireEvent.change(screen.getByRole('searchbox', { name: '닉네임 검색' }), {
      target: { value: '경진' },
    });
    fireEvent.click(screen.getByRole('button', { name: '검색' }));

    await waitFor(() => expect(router.state.location.search).toEqual({ q: '경진' }));
    await waitFor(() => expect(rowNames()).toEqual(['경진']));

    fireEvent.click(screen.getByRole('button', { name: '검색어 지우기' }));
    await waitFor(() => expect(router.state.location.search).toEqual({}));
    // 폼을 새로 그리지 않아 지운 뒤에도 입력창에 초점 유지
    expect(screen.getByRole('searchbox', { name: '닉네임 검색' })).toHaveFocus();
    await waitFor(() => expect(rowNames()).toHaveLength(8));
  });

  it('행을 누르면 회원 상세를 열고 기간·사유를 골라야 정지할 수 있으며 정지하면 목록에서 빠진다', async () => {
    renderScreen();
    fireEvent.click(await screen.findByRole('button', { name: '경진' }));

    const dialog = await screen.findByRole('dialog', { name: '경진' });
    const submit = within(dialog).getByRole('button', { name: '7일 정지하기' });
    expect(submit).toBeDisabled();

    fireEvent.click(within(dialog).getByRole('button', { name: '30일' }));
    expect(within(dialog).getByRole('button', { name: '30일' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(within(dialog).getByRole('button', { name: '30일 정지하기' })).toBeDisabled();

    const user = userEvent.setup();
    await user.click(within(dialog).getByRole('combobox', { name: '정지 사유 (회원에게 보여요)' }));
    await user.click(await screen.findByRole('option', { name: '괴롭힘・욕설' }));
    const ready = within(dialog).getByRole('button', { name: '30일 정지하기' });
    await waitFor(() => expect(ready).toBeEnabled());

    fireEvent.click(ready);
    // Drawer가 열린 동안 뒤 목록은 화면 읽기에서 숨겨지므로 상세의 가입 상태 배지로 정지 완료 확인
    expect(await within(dialog).findByText('정지', {}, { timeout: 3000 })).toBeInTheDocument();

    fireEvent.keyDown(dialog, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(screen.queryByRole('button', { name: '경진' })).toBeNull());
  });

  it('상세에서 신고 목록 보기를 누르면 신고 내역으로 바뀌고 뒤로 가면 상세로 돌아온다', async () => {
    renderScreen();
    fireEvent.click(await screen.findByRole('button', { name: '경진' }));
    const dialog = await screen.findByRole('dialog', { name: '경진' });

    fireEvent.click(within(dialog).getByRole('button', { name: '신고 목록 보기' }));

    expect(await screen.findByRole('dialog', { name: '신고 내역' })).toBeInTheDocument();
    expect(screen.getByRole('list', { name: '신고 목록' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '회원 상세로' }));
    expect(await screen.findByRole('dialog', { name: '경진' })).toBeInTheDocument();
  });

  it('창 높이에 맞춰 한 페이지 행 수를 정하고 창을 키우면 보던 회원이 든 페이지로 옮긴다', async () => {
    const router = renderScreen('/members?page=2');
    // 8행 기준 2페이지: 13명 중 9~13번째
    await waitFor(() => expect(rowNames()).toHaveLength(5));
    const firstOnPage = rowNames()[0];

    // 12행이 들어가는 높이: 57 + 12×49 + 11×12 + 98
    setWindowHeight(875);
    fireEvent(window, new Event('resize'));

    // 9번째 회원은 12행 기준 1페이지
    await waitFor(() => expect(router.state.location.search).toEqual({}));
    await waitFor(() => expect(rowNames()).toHaveLength(12));
    expect(rowNames()).toContain(firstOnPage);
  });

  it('창을 줄여도 보던 회원이 든 페이지를 지킨다', async () => {
    // 12행 기준 2페이지: 13명 중 13번째 한 명
    setWindowHeight(875);
    const router = renderScreen('/members?page=2');
    await waitFor(() => expect(rowNames()).toHaveLength(1));
    const firstOnPage = rowNames()[0];

    // 최소 5행 높이로 줄이면 13번째는 5행 기준 3페이지
    setWindowHeight(400);
    fireEvent(window, new Event('resize'));

    await waitFor(() => expect(router.state.location.search).toEqual({ page: 3 }));
    await waitFor(() => expect(rowNames()).toEqual([firstOnPage]));
  });

  it('검색하지 않은 입력을 지우면 보던 페이지를 유지한다', async () => {
    const router = renderScreen('/members?page=2');
    await waitFor(() => expect(rowNames()).toHaveLength(5));

    fireEvent.change(screen.getByRole('searchbox', { name: '닉네임 검색' }), {
      target: { value: '경' },
    });
    fireEvent.click(screen.getByRole('button', { name: '검색어 지우기' }));

    expect(router.state.location.search).toEqual({ page: 2 });
  });

  it('검색 확인 중에 지우면 끝난 검색 결과를 반영하지 않는다', async () => {
    const router = renderScreen();
    await screen.findByRole('button', { name: '빵돌이' });
    const input = screen.getByRole('searchbox', { name: '닉네임 검색' });

    fireEvent.change(input, { target: { value: '경진' } });
    fireEvent.click(screen.getByRole('button', { name: '검색' }));
    fireEvent.click(screen.getByRole('button', { name: '검색어 지우기' }));

    // 확인 요청(400ms)이 끝난 뒤에도 지운 상태 그대로
    await waitFor(() => expect(screen.getByRole('button', { name: '검색' })).toBeDisabled());
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(router.state.location.search).toEqual({});
    expect(input).toHaveValue('');
  });

  it('탭을 바꾼 직후 보이는 이전 탭 행을 누르면 그 행의 처리 상태로 상세를 연다', async () => {
    renderScreen();
    await screen.findByRole('button', { name: '경진' });

    fireEvent.click(screen.getByRole('tab', { name: /조치/ }));
    // 조치 탭 목록이 오기 전, 접수 탭의 행을 누름
    fireEvent.click(screen.getByRole('button', { name: '경진' }));

    const dialog = await screen.findByRole('dialog', { name: '경진' });
    expect(within(dialog).getByRole('button', { name: '7일 정지하기' })).toBeInTheDocument();
  });

  it('소속 번치는 최근 신고가 접수된 번치를 앞에 보인다', async () => {
    renderScreen();
    const row = (await screen.findByRole('button', { name: '경진' })).closest('[role="row"]');
    expect(row).not.toBeNull();
    expect(within(row as HTMLElement).getByText(/^여행가조/)).toBeInTheDocument();
  });
});
