import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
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
import { FAKE_DELAY_MS } from '@/test/fake';
import { processReport, resetFakeReports } from '@/test/fakes/reports';
import { validateReportsSearch } from '../search';
import { ReportsScreen } from './ReportsScreen';

// 실제 API 대신 테스트용 가짜 신고 서버(같은 함수 모양)
vi.mock('@/api/reports/api', () => import('@/test/fakes/reports'));

// 표가 화면 맨 위(테스트 환경은 위치 0)에 있을 때 8행이 들어가는 창 높이: 57 + 8×49 + 7×12 + 98
const EIGHT_ROWS_HEIGHT = 631;

beforeEach(() => {
  resetFakeReports();
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: EIGHT_ROWS_HEIGHT });
});
// 앞 테스트에서 진행 중이던 가짜 요청이 초기화한 데이터를 바꾸지 않게(상세 조회는 접수 → 검토 중으로 바꿈) 끝날 때 취소
let queryClient: QueryClient | null = null;
afterEach(async () => {
  cleanup();
  await queryClient?.cancelQueries();
  queryClient?.clear();
  queryClient = null;
  // 취소 신호를 받지 않는 처리 요청·처리 뒤 다시 받기가 남아 있으면 다음 테스트가 초기화하기 전에 끝나게 가짜 요청 시간만큼 기다림
  // (기다리지 않으면 삭제 테스트가 앞 테스트의 남은 요청 때문에 실패하는 것을 확인함)
  await new Promise((resolve) => setTimeout(resolve, FAKE_DELAY_MS + 100));
});

// 실제 route와 같은 id(/_admin/reports)로 만들어 getRouteApi가 같은 route를 찾게 함
const renderScreen = (path = '/reports') => {
  const rootRoute = createRootRoute({ component: Outlet });
  const adminRoute = createRoute({
    getParentRoute: () => rootRoute,
    id: '_admin',
    component: Outlet,
  });
  const reportsRoute = createRoute({
    getParentRoute: () => adminRoute,
    path: 'reports',
    validateSearch: validateReportsSearch,
    component: ReportsScreen,
  });
  const router = createRouter({
    routeTree: rootRoute.addChildren([adminRoute.addChildren([reportsRoute])]),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  const client = createQueryClient({ queries: { retry: false } });
  queryClient = client;
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
};

const table = () => screen.getByRole('table', { name: '신고 목록' });
const rowNames = () =>
  within(table())
    .queryAllByRole('button')
    .map((button) => button.textContent);
const BUNDLE = '「성수 빵지순례」 사진 12장';
const BUNCH = '광고번치24・부업・재테크 DM 주세요';
const COMMENT = '"너 진짜 별로다ㅋㅋ"';

// 첫 목록은 창 높이를 잰 뒤 가짜 요청(400ms)으로 받아 전체 실행에서는 1초를 넘길 수 있음
const SLOW = { timeout: 3000 };
const openDetail = async (name: string, title: string) => {
  fireEvent.click(await screen.findByRole('button', { name }, SLOW));
  return screen.findByRole('dialog', { name: title }, SLOW);
};
/** 처리 이력 줄(「유형 | 내용」)에 그 글이 있는지 */
const historyHas = (dialog: HTMLElement, text: string) =>
  within(dialog)
    .getAllByRole('listitem')
    .some((item) => item.textContent?.includes(text));

describe('ReportsScreen', () => {
  it('처음에는 접수 탭 최신순 목록과 탭별 건수·전체 건수를 보여 준다', async () => {
    renderScreen();

    expect(
      await screen.findByRole('button', { name: '"진짜 못생겼다ㅋㅋ 이런 걸 왜 올리냐"' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /접수/ })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: /접수/ })).toHaveTextContent('11');
    expect(screen.getByText('11개')).toBeInTheDocument();
    expect(rowNames()).toHaveLength(8);
    // 작성자가 없는 번들·번치 신고는 「-」
    const bundleRow = screen.getByRole('button', { name: BUNDLE }).closest('[role="row"]');
    expect(within(bundleRow as HTMLElement).getByText('-')).toBeInTheDocument();
  });

  it('조치 탭에서만 처리 결과 필터를 보이고 탭을 바꾸면 처리 결과를 지운다', async () => {
    const router = renderScreen('/reports?tab=actioned&result=hidden');
    expect(await screen.findByRole('combobox', { name: '처리 결과' })).toBeInTheDocument();
    await waitFor(() => expect(rowNames()).toEqual(['"광고 그만 몰려라ㅋㅋ"']));

    fireEvent.click(screen.getByRole('tab', { name: /기각/ }));

    await waitFor(() => expect(router.state.location.search).toEqual({ tab: 'dismissed' }));
    expect(screen.queryByRole('combobox', { name: '처리 결과' })).toBeNull();
  });

  it('필터 결과가 없으면 필터 0건 문구를 보인다', async () => {
    renderScreen('/reports?target=bunch&reason=privacy');
    expect(await screen.findByText('조건에 맞는 신고가 없어요.')).toBeInTheDocument();
    expect(screen.getByText('필터를 바꿔 다시 확인해주세요.')).toBeInTheDocument();
  });

  it('작성자·번치 이름으로 검색하고 결과가 없으면 문구를 보인다', async () => {
    const router = renderScreen();
    await screen.findByRole('button', { name: BUNDLE });
    const input = screen.getByRole('searchbox', { name: '작성자 및 번치 이름 검색' });

    fireEvent.change(input, { target: { value: '없는번치' } });
    fireEvent.click(screen.getByRole('button', { name: '검색' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '검색 결과가 없어요. 다시 확인해주세요.',
    );

    fireEvent.change(input, { target: { value: '광고번치24' } });
    fireEvent.click(screen.getByRole('button', { name: '검색' }));
    await waitFor(() => expect(router.state.location.search).toEqual({ q: '광고번치24' }));
    await waitFor(() => expect(rowNames()).toEqual([BUNCH]));
  });

  it('번들 상세를 열면 검토 중으로 바뀌고 번치 누적 신고와 처리 방법 4개를 보인다', async () => {
    renderScreen();
    const dialog = await openDetail(BUNDLE, '번들 신고');

    expect(await within(dialog).findByText('검토 중')).toBeInTheDocument();
    expect(within(dialog).getByText('#R-1030')).toBeInTheDocument();
    // 검토 중 전환은 처리 이력에 남기지 않음
    expect(within(dialog).getByText('처리 이력이 없어요.')).toBeInTheDocument();
    expect(within(dialog).getByRole('heading', { name: /번치 누적 신고/ })).toBeInTheDocument();
    expect(within(dialog).getByRole('radio', { name: '숨김' })).toBeInTheDocument();
    expect(within(dialog).getByRole('radio', { name: '번치 이용 정지' })).toBeInTheDocument();
    expect(
      within(dialog).getByRole('button', { name: '신고 처리 조건을 선택해 주세요.' }),
    ).toBeDisabled();
    // 목록에서도 접수 탭에서 빠짐(Drawer가 열린 동안 뒤 화면은 화면 읽기에서 숨겨져 hidden으로 찾음)
    await waitFor(() =>
      expect(screen.getByRole('tab', { name: /접수/, hidden: true })).toHaveTextContent('10'),
    );
  });

  it('번치 이용 정지는 기본 30일, 확인창에서 정지하면 Drawer를 닫는다', async () => {
    renderScreen();
    const dialog = await openDetail(BUNDLE, '번들 신고');
    fireEvent.click(await within(dialog).findByRole('radio', { name: '번치 이용 정지' }));

    expect(within(dialog).getByRole('button', { name: '30일' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    fireEvent.click(within(dialog).getByRole('button', { name: '7일' }));
    fireEvent.click(within(dialog).getByRole('button', { name: '번치 7일 정지하기' }));

    const confirm = await screen.findByRole('alertdialog', {
      name: '빵순이들 번치를 7일 정지할까요?',
    });
    expect(confirm).toHaveTextContent('이 번치에 남은 검토 중 신고 2건도 함께');
    fireEvent.click(within(confirm).getByRole('button', { name: '정지하기' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), { timeout: 3000 });
    await waitFor(() => expect(screen.queryByRole('button', { name: BUNDLE })).toBeNull());
  });

  it('보는 사이 다른 관리자가 처리한 신고(409)면 확인창만 닫고 처리 영역이 사라진다', async () => {
    renderScreen();
    const dialog = await openDetail(BUNDLE, '번들 신고');
    fireEvent.click(await within(dialog).findByRole('radio', { name: '삭제' }));
    fireEvent.click(within(dialog).getByRole('button', { name: '삭제로 처리' }));
    const confirm = await screen.findByRole('alertdialog', { name: '이 번들을 삭제할까요?' });
    // 다른 관리자가 먼저 기각함
    await processReport('1030', { action: 'dismiss', memo: '' });
    fireEvent.click(within(confirm).getByRole('button', { name: '삭제하기' }));

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), SLOW);
    await waitFor(() => expect(within(dialog).queryByRole('radio')).toBeNull(), SLOW);
    expect(within(dialog).getAllByText('기각').length).toBeGreaterThan(0);
  });

  it('번들 삭제는 확인창을 거치고 삭제하면 조치로 바뀌며 처리 영역이 사라진다', async () => {
    renderScreen();
    const dialog = await openDetail(BUNDLE, '번들 신고');
    fireEvent.click(await within(dialog).findByRole('radio', { name: '삭제' }));
    fireEvent.click(within(dialog).getByRole('button', { name: '삭제로 처리' }));

    const confirm = await screen.findByRole('alertdialog', { name: '이 번들을 삭제할까요?' });
    expect(confirm).toHaveTextContent('이 번들에 접수된 신고 3건은 모두 ‘조치’ 상태로 변경돼요.');
    fireEvent.click(within(confirm).getByRole('button', { name: '삭제하기' }));

    expect(await within(dialog).findByText('조치', {}, { timeout: 3000 })).toBeInTheDocument();
    await waitFor(() => expect(within(dialog).queryByRole('radio')).toBeNull());
    expect(within(dialog).getByText('삭제됨')).toBeInTheDocument();
  });

  it('댓글은 바로 숨기고, 숨긴 신고는 숨김 해제할 수 있다', async () => {
    renderScreen();
    const dialog = await openDetail(COMMENT, '댓글・답글 신고');
    fireEvent.click(await within(dialog).findByRole('radio', { name: '숨김' }));
    fireEvent.click(within(dialog).getByRole('button', { name: '숨김으로 처리' }));

    const unhide = await within(dialog).findByRole(
      'button',
      { name: '숨김 해제' },
      { timeout: 3000 },
    );
    fireEvent.click(unhide);

    await waitFor(() => expect(historyHas(dialog, '숨김 해제관리자 해제')).toBe(true), SLOW);
    expect(within(dialog).queryByRole('button', { name: '숨김 해제' })).toBeNull();
  });

  it('답글을 삭제하면 삭제됨을 붙이고 작성자 누적 신고에 내부 메모와 함께 남긴다', async () => {
    renderScreen();
    const dialog = await openDetail('"너네 번치 다 알바지?"', '댓글・답글 신고');
    fireEvent.click(await within(dialog).findByRole('radio', { name: '삭제' }));
    fireEvent.change(within(dialog).getByRole('textbox', { name: /내부 메모/ }), {
      target: { value: '반복 비하 확인' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: '삭제로 처리' }));

    expect(await within(dialog).findByText('삭제됨', {}, SLOW)).toBeInTheDocument();
    expect(await within(dialog).findByText('메모 반복 비하 확인')).toBeInTheDocument();
  });

  it('번치 신고는 이용 정지·기각 두 가지이고 기간에 맞춰 버튼 문구가 바뀐다', async () => {
    renderScreen();
    const dialog = await openDetail(BUNCH, '번치 신고');
    expect(await within(dialog).findAllByRole('radio')).toHaveLength(2);
    expect(within(dialog).getByText('6곳')).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('radio', { name: '이용 정지' }));
    expect(within(dialog).getByRole('button', { name: '30일 정지하기' })).toBeEnabled();
    expect(within(dialog).getByText(/정지 기간이 끝나면 자동으로 풀려요/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: '영구정지' }));
    expect(within(dialog).getByRole('button', { name: '영구 정지하기' })).toBeEnabled();
    // 영구정지는 풀리지 않아 자동 해제 안내를 빼고 보임
    expect(within(dialog).queryByText(/자동으로 풀려요/)).toBeNull();
  });

  it('보는 사이 작성자가 지운 신고는 처리하지 않고 삭제됨 상태로 다시 그린다', async () => {
    renderScreen('/reports?page=2');
    const dialog = await openDetail('"광고 그만 올려라ㅋㅋ"', '댓글・답글 신고');
    expect(await within(dialog).findByText('・ 정지 이력 1회')).toBeInTheDocument();
    fireEvent.click(await within(dialog).findByRole('radio', { name: '숨김' }));
    fireEvent.click(within(dialog).getByRole('button', { name: '숨김으로 처리' }));

    expect(await within(dialog).findByText('삭제됨', {}, { timeout: 3000 })).toBeInTheDocument();
    await waitFor(() => expect(within(dialog).queryByRole('radio')).toBeNull());
    expect(historyHas(dialog, '작성자 삭제자동 처리')).toBe(true);
    // 자동 조치된 신고에는 정지 표시를 붙이지 않음(9.3.17 예외)
    expect(within(dialog).queryByText('・ 정지 이력 1회')).toBeNull();
  });

  it('신고 목록 보기에서 신고 사유로 거르고 0건이면 문구를 보인다', async () => {
    renderScreen();
    const dialog = await openDetail(BUNCH, '번치 신고');
    fireEvent.click(await within(dialog).findByRole('button', { name: '신고 목록 보기' }));

    expect(await screen.findByRole('dialog', { name: '신고 내역' })).toBeInTheDocument();
    expect(
      within(screen.getByRole('list', { name: '신고 목록' })).getAllByRole('listitem'),
    ).toHaveLength(2);

    const user = userEvent.setup();
    await user.click(screen.getByRole('combobox', { name: '신고 사유' }));
    await user.click(await screen.findByRole('option', { name: '개인정보 노출' }));
    expect(await screen.findByText('선택한 사유로 접수된 신고가 없어요.')).toBeInTheDocument();
  });

  it('주소로 열 신고를 받으면 그 신고 상세를 열고 주소에서는 지운다', async () => {
    const router = renderScreen('/reports?report=1029');

    expect(
      await screen.findByRole('dialog', { name: '댓글・답글 신고' }, SLOW),
    ).toBeInTheDocument();
    await waitFor(() => expect(router.state.location.search).toEqual({}));
  });

  it('번치 누적 신고가 3건을 넘으면 회원・번치 관리 번들 신고 내역으로 가는 「외 N건 더보기」를 둔다', async () => {
    renderScreen();
    const dialog = await openDetail(BUNDLE, '번들 신고');

    const more = await within(dialog).findByRole('link', { name: /외 2건 더보기/ });
    expect(more.getAttribute('href')).toBe('/members?tab=bunches&open=b_2041&view=reports');
  });
});
