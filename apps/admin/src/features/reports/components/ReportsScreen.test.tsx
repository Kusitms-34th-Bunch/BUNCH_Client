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
import { fail, installFetchServer, type FetchServer } from '@/test/fetchServer';
import {
  bunchReportDetail,
  bundleReportDetail,
  commentReportDetail,
  reportAccumulation,
  reportEntry,
  reportList,
  reportSummary,
} from '@/test/fixtures/reports';
import { validateReportsSearch } from '../search';
import { ReportsScreen } from './ReportsScreen';

// 표가 화면 맨 위(테스트 환경은 위치 0)에 있을 때 8행이 들어가는 창 높이: 57 + 8×49 + 7×12 + 98
const EIGHT_ROWS_HEIGHT = 631;

const STATUS_COUNTS = { RECEIVED: 11, REVIEWING: 4, ACTIONED: 5, DISMISSED: 2 };
const BUNDLE_ROW = reportSummary(1030, {
  type: 'BUNDLE',
  preview: { bundleTitle: '성수 빵지순례', photoCount: 12 },
  authorMemberId: null,
  authorNickname: null,
  reason: 'SPAM',
  reportCount: 3,
});
const BUNCH_ROW = reportSummary(1031, {
  type: 'BUNCH',
  preview: { introduction: '광고번치24・부업・재테크 DM 주세요' },
  authorMemberId: null,
  authorNickname: null,
  bunchName: '광고번치24',
  reason: 'SPAM',
  reportCount: 2,
});
// 접수 탭 첫 쪽(전체 11건 중 8건)
const RECEIVED_ROWS = [
  reportSummary(1029, { preview: { text: '진짜 못생겼다ㅋㅋ 이런 걸 왜 올리냐' }, reportCount: 3 }),
  BUNDLE_ROW,
  BUNCH_ROW,
  reportSummary(1032, { preview: { text: 'DM 주세요 하루 30분 부업 알려드림' } }),
  reportSummary(1033, { preview: { text: '너 진짜 별로다ㅋㅋ' } }),
  reportSummary(1034, {
    type: 'BUNCH',
    preview: { introduction: '성수러버-프로필 사진' },
    authorNickname: null,
  }),
  reportSummary(1035, { type: 'REPLY', preview: { text: '너네 번치 다 알바지?' } }),
  reportSummary(1036, { type: 'REPLY', preview: { text: '그 번치 사람들 다 이상함' } }),
];
// 전체 건수는 첫 쪽 그대로면 접수 탭 건수, 걸러 준 행이면 그 수
const receivedPage = (
  rows: ReturnType<typeof reportSummary>[] = RECEIVED_ROWS,
  statusCounts = STATUS_COUNTS,
) =>
  reportList(rows, {
    totalCount: rows === RECEIVED_ROWS ? statusCounts.RECEIVED : rows.length,
    statusCounts,
  });

const AT = '2026-11-01T06:00:00Z';
const BUNDLE_ENTRIES = [
  reportEntry(1030),
  reportEntry(1041, { reportedAt: '2026-10-31T06:40:00Z' }),
  reportEntry(1042, { reportedAt: '2026-10-30T10:40:00Z', reason: 'HARASSMENT' }),
];
/** 번치 누적 5회(최근 3건 + 외 2건), 정지 이력 1회인 빵순이들 번들 신고 */
const bundleDetail = (overrides: Record<string, unknown> = {}) =>
  bundleReportDetail(1030, {
    reportCount: 3,
    unhandledCount: 3,
    suspensionCount: 1,
    accumulation: reportAccumulation(),
    ...overrides,
  });

let server: FetchServer;

beforeEach(() => {
  server = installFetchServer();
  server.on('GET', 'v1/admin/reports', () => receivedPage());
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: EIGHT_ROWS_HEIGHT });
});
let queryClient: QueryClient | null = null;
afterEach(async () => {
  cleanup();
  await queryClient?.cancelQueries();
  queryClient?.clear();
  queryClient = null;
  expect(server.unhandled).toEqual([]);
  vi.unstubAllGlobals();
});

/** 상세·신고 내역·일괄 처리 건수 흉내. 상세는 요청마다 다시 읽어 테스트 지역 변수로 바뀐 상태 반영 */
const serveDetail = (
  id: number,
  detail: () => unknown,
  { entries = [reportEntry(id)], bulkCount = 0 }: { entries?: unknown[]; bulkCount?: number } = {},
) => {
  server.on('GET', `v1/admin/reports/${id}`, () => detail());
  server.on('GET', `v1/admin/reports/${id}/history`, () => ({ reports: entries }));
  server.on('GET', `v1/admin/reports/${id}/suspension-preview`, () => ({ bulkCount }));
};
const actionBodies = () =>
  server.callsTo('POST', 'v1/admin/reports/:id/actions').map((call) => call.body);
const listQueries = () =>
  server.callsTo('GET', 'v1/admin/reports').map((call) => call.searchParams);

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

// 첫 목록은 창 높이를 잰 뒤 받아 전체 실행에서는 1초를 넘길 수 있음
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
    expect(listQueries().at(-1)).toEqual({
      status: 'RECEIVED',
      sort: 'LATEST',
      page: '1',
      size: '8',
    });
    expect(screen.getByRole('tab', { name: /접수/ })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: /접수/ })).toHaveTextContent('11');
    expect(screen.getByText('11개')).toBeInTheDocument();
    expect(rowNames()).toHaveLength(8);
    // 작성자가 없는 번들·번치 신고는 「-」
    const bundleRow = screen.getByRole('button', { name: BUNDLE }).closest('[role="row"]');
    expect(within(bundleRow as HTMLElement).getByText('-')).toBeInTheDocument();
  });

  it('조치 탭에서만 처리 결과 필터를 보이고 탭을 바꾸면 처리 결과를 지운다', async () => {
    server.on('GET', 'v1/admin/reports', ({ searchParams }) =>
      searchParams.status === 'ACTIONED'
        ? reportList(
            [
              reportSummary(1045, {
                preview: { text: '광고 그만 몰려라ㅋㅋ' },
                status: 'ACTIONED',
              }),
            ],
            { statusCounts: STATUS_COUNTS },
          )
        : reportList([], { statusCounts: STATUS_COUNTS }),
    );
    const router = renderScreen('/reports?tab=actioned&result=hidden');
    expect(await screen.findByRole('combobox', { name: '처리 결과' })).toBeInTheDocument();
    await waitFor(() => expect(rowNames()).toEqual(['"광고 그만 몰려라ㅋㅋ"']));
    expect(listQueries().at(-1)).toMatchObject({ status: 'ACTIONED', result: 'HIDDEN' });

    fireEvent.click(screen.getByRole('tab', { name: /기각/ }));

    await waitFor(() => expect(router.state.location.search).toEqual({ tab: 'dismissed' }));
    expect(screen.queryByRole('combobox', { name: '처리 결과' })).toBeNull();
    await waitFor(() => expect(listQueries().at(-1)?.status).toBe('DISMISSED'));
    expect(listQueries().at(-1)).not.toHaveProperty('result');
  });

  it('필터 결과가 없으면 필터 0건 문구를 보인다', async () => {
    server.on('GET', 'v1/admin/reports', () => reportList([], { statusCounts: STATUS_COUNTS }));
    renderScreen('/reports?target=bunch&reason=privacy');
    expect(await screen.findByText('조건에 맞는 신고가 없어요.')).toBeInTheDocument();
    expect(screen.getByText('필터를 바꿔 다시 확인해주세요.')).toBeInTheDocument();
    expect(listQueries().at(-1)).toMatchObject({ type: 'BUNCH', reason: 'PERSONAL_INFORMATION' });
  });

  it('작성자·번치 이름으로 검색하고 결과가 없으면 문구를 보인다', async () => {
    server.on('GET', 'v1/admin/reports', ({ searchParams }) => {
      if (searchParams.query === '없는번치') return receivedPage([]);
      if (searchParams.query === '광고번치24') {
        return receivedPage(searchParams.status === 'RECEIVED' ? [BUNCH_ROW] : []);
      }
      return receivedPage();
    });
    const router = renderScreen();
    await screen.findByRole('button', { name: BUNDLE });
    const input = screen.getByRole('searchbox', { name: '작성자 및 번치 이름 검색' });

    fireEvent.change(input, { target: { value: '없는번치' } });
    fireEvent.click(screen.getByRole('button', { name: '검색' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '검색 결과가 없어요. 다시 확인해주세요.',
    );
    // 모든 탭에 물어본 뒤 없다고 판단
    const searched = listQueries().filter((query) => query.query === '없는번치');
    expect(new Set(searched.map((query) => query.status))).toEqual(
      new Set(['RECEIVED', 'REVIEWING', 'ACTIONED', 'DISMISSED']),
    );

    fireEvent.change(input, { target: { value: '광고번치24' } });
    fireEvent.click(screen.getByRole('button', { name: '검색' }));
    await waitFor(() => expect(router.state.location.search).toEqual({ q: '광고번치24' }));
    await waitFor(() => expect(rowNames()).toEqual([BUNCH]));
  });

  it('번들 상세를 열면 검토 중으로 바뀌고 번치 누적 신고와 처리 방법 4개를 보인다', async () => {
    // 상세 조회가 서버에서 접수 → 검토 중으로 바꾼 것을 다시 받은 목록 건수로 흉내
    let received = STATUS_COUNTS.RECEIVED;
    server.on('GET', 'v1/admin/reports', () =>
      receivedPage(RECEIVED_ROWS, { ...STATUS_COUNTS, RECEIVED: received }),
    );
    serveDetail(
      1030,
      () => {
        received = 10;
        return bundleDetail();
      },
      { entries: BUNDLE_ENTRIES, bulkCount: 2 },
    );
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
    let suspended = false;
    server.on('GET', 'v1/admin/reports', () =>
      receivedPage(suspended ? RECEIVED_ROWS.filter((row) => row !== BUNDLE_ROW) : RECEIVED_ROWS),
    );
    serveDetail(1030, () => bundleDetail(), { entries: BUNDLE_ENTRIES, bulkCount: 2 });
    server.on('POST', 'v1/admin/reports/:id/actions', () => {
      suspended = true;
      return null;
    });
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
    expect(actionBodies()).toEqual([{ action: 'SUSPEND', period: 'DAYS_7' }]);
  });

  it('보는 사이 다른 관리자가 처리한 신고(409)면 확인창만 닫고 처리 영역이 사라진다', async () => {
    let dismissedByOther = false;
    serveDetail(
      1030,
      () =>
        dismissedByOther
          ? bundleDetail({
              status: 'DISMISSED',
              actions: [{ action: 'DISMISS', reason: 'SPAM', createdAt: AT }],
            })
          : bundleDetail(),
      { entries: BUNDLE_ENTRIES },
    );
    server.on('POST', 'v1/admin/reports/:id/actions', () => fail(409, 'ADMIN_002'));
    renderScreen();
    const dialog = await openDetail(BUNDLE, '번들 신고');
    fireEvent.click(await within(dialog).findByRole('radio', { name: '삭제' }));
    fireEvent.click(within(dialog).getByRole('button', { name: '삭제로 처리' }));
    const confirm = await screen.findByRole('alertdialog', { name: '이 번들을 삭제할까요?' });
    // 다른 관리자가 먼저 기각함
    dismissedByOther = true;
    fireEvent.click(within(confirm).getByRole('button', { name: '삭제하기' }));

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), SLOW);
    await waitFor(() => expect(within(dialog).queryByRole('radio')).toBeNull(), SLOW);
    expect(within(dialog).getAllByText('기각').length).toBeGreaterThan(0);
  });

  it('번들 삭제는 확인창을 거치고 삭제하면 조치로 바뀌며 처리 영역이 사라진다', async () => {
    let deleted = false;
    serveDetail(
      1030,
      () =>
        deleted
          ? bundleDetail({
              status: 'ACTIONED',
              deleted: true,
              actions: [{ action: 'DELETE', reason: 'SPAM', createdAt: AT }],
            })
          : bundleDetail(),
      { entries: BUNDLE_ENTRIES },
    );
    server.on('POST', 'v1/admin/reports/:id/actions', () => {
      deleted = true;
      return null;
    });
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
    expect(actionBodies()).toEqual([{ action: 'DELETE' }]);
  });

  it('댓글은 바로 숨기고, 숨긴 신고는 숨김 해제할 수 있다', async () => {
    let hidden = false;
    let unhidden = false;
    const hideEntry = { action: 'HIDE' as const, reason: 'HARASSMENT' as const, createdAt: AT };
    const unhideEntry = { action: 'UNHIDE' as const, createdAt: '2026-11-01T07:00:00Z' };
    serveDetail(1033, () =>
      commentReportDetail(
        1033,
        hidden || unhidden
          ? { status: 'ACTIONED', actions: unhidden ? [unhideEntry, hideEntry] : [hideEntry] }
          : {},
        { hidden },
      ),
    );
    server.on('POST', 'v1/admin/reports/:id/actions', () => {
      hidden = true;
      return null;
    });
    server.on('POST', 'v1/admin/reports/:id/unhide', () => {
      hidden = false;
      unhidden = true;
      return null;
    });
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
    expect(actionBodies()).toEqual([{ action: 'HIDE' }]);
    expect(server.callsTo('POST', 'v1/admin/reports/1033/unhide')).toHaveLength(1);
  });

  it('답글을 삭제하면 삭제됨을 붙이고 작성자 누적 신고에 내부 메모와 함께 남긴다', async () => {
    // 서버가 처리 요청의 메모를 누적 신고 최근 조치에 남긴 응답을 흉내
    let memo: string | null = null;
    const reply = {
      type: 'REPLY',
      authorNickname: '경진',
      bunchName: '퇴근런클럽',
      content: '너네 번치 다 알바지?',
    };
    serveDetail(1035, () =>
      memo === null
        ? commentReportDetail(1035, {}, reply)
        : commentReportDetail(
            1035,
            {
              status: 'ACTIONED',
              actions: [{ action: 'DELETE', reason: 'OTHER', createdAt: AT }],
              accumulation: reportAccumulation({
                count: 3,
                moreCount: 0,
                recent: [
                  {
                    processedAt: AT,
                    type: 'REPLY',
                    text: '너네 번치 다 알바지?',
                    action: 'DELETE',
                    memo,
                  },
                ],
              }),
            },
            { ...reply, deleted: true },
          ),
    );
    server.on('POST', 'v1/admin/reports/:id/actions', ({ body }) => {
      memo = (body as { memo?: string }).memo ?? '';
      return null;
    });
    renderScreen();
    const dialog = await openDetail('"너네 번치 다 알바지?"', '댓글・답글 신고');
    fireEvent.click(await within(dialog).findByRole('radio', { name: '삭제' }));
    fireEvent.change(within(dialog).getByRole('textbox', { name: /내부 메모/ }), {
      target: { value: '반복 비하 확인' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: '삭제로 처리' }));

    expect(await within(dialog).findByText('삭제됨', {}, SLOW)).toBeInTheDocument();
    expect(await within(dialog).findByText('메모 반복 비하 확인')).toBeInTheDocument();
    expect(actionBodies()).toEqual([{ action: 'DELETE', memo: '반복 비하 확인' }]);
  });

  it('번치 신고는 이용 정지·기각 두 가지이고 기간에 맞춰 버튼 문구가 바뀐다', async () => {
    serveDetail(1031, () => bunchReportDetail(1031, { reportCount: 2 }));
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
    server.on('GET', 'v1/admin/reports', ({ searchParams }) =>
      searchParams.page === '2'
        ? reportList(
            [
              reportSummary(1040, {
                type: 'REPLY',
                preview: { text: '광고 그만 올려라ㅋㅋ' },
                authorNickname: '은우',
              }),
            ],
            { totalCount: 11, statusCounts: STATUS_COUNTS, page: 2 },
          )
        : receivedPage(),
    );
    // 처리 요청 때 서버는 이미 작성자 삭제로 자동 조치해 409, 다시 받은 상세에 그 사유가 있음
    let authorDeleted = false;
    const reply = {
      type: 'REPLY',
      authorNickname: '은우',
      bunchName: '퇴근런클럽',
      content: '광고 그만 올려라ㅋㅋ',
    };
    serveDetail(1040, () =>
      authorDeleted
        ? commentReportDetail(
            1040,
            {
              status: 'ACTIONED',
              deleted: true,
              suspensionCount: 1,
              actions: [{ action: 'AUTHOR_DELETED', createdAt: AT }],
            },
            reply,
          )
        : commentReportDetail(1040, { suspensionCount: 1 }, reply),
    );
    server.on('POST', 'v1/admin/reports/:id/actions', () => {
      authorDeleted = true;
      return fail(409, 'ADMIN_002');
    });
    renderScreen('/reports?page=2');
    const dialog = await openDetail('"광고 그만 올려라ㅋㅋ"', '댓글・답글 신고');
    expect(listQueries().some((query) => query.page === '2')).toBe(true);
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
    serveDetail(1031, () => bunchReportDetail(1031, { reportCount: 2 }), {
      entries: [reportEntry(1031), reportEntry(1043, { reportedAt: '2026-10-31T00:00:00Z' })],
    });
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
    serveDetail(1029, () =>
      commentReportDetail(1029, {}, { content: '진짜 못생겼다ㅋㅋ 이런 걸 왜 올리냐' }),
    );
    const router = renderScreen('/reports?report=1029');

    expect(
      await screen.findByRole('dialog', { name: '댓글・답글 신고' }, SLOW),
    ).toBeInTheDocument();
    await waitFor(() => expect(router.state.location.search).toEqual({}));
    expect(server.callsTo('GET', 'v1/admin/reports/1029')).toHaveLength(1);
  });

  it('탭을 바꾸면 새 탭 목록을 받는 동안 이전 탭 행을 남기지 않는다(Skeleton)', async () => {
    let answer = () => {};
    server.on('GET', 'v1/admin/reports', ({ searchParams }) =>
      searchParams.status === 'DISMISSED'
        ? new Promise((resolve) => {
            answer = () =>
              resolve(
                reportList(
                  [reportSummary(1040, { status: 'DISMISSED', preview: { text: '기각된 댓글' } })],
                  {
                    statusCounts: STATUS_COUNTS,
                  },
                ),
              );
          })
        : receivedPage(),
    );
    renderScreen();
    expect(await screen.findByRole('button', { name: BUNDLE }, SLOW)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /기각/ }));
    // 탭은 이미 바뀌었고, 아래에 접수 탭 행이 남지 않음(탭 건수는 그대로)
    await waitFor(() =>
      expect(screen.getByRole('tab', { name: /기각/ })).toHaveAttribute('aria-selected', 'true'),
    );
    expect(screen.queryByRole('button', { name: BUNDLE })).toBeNull();
    expect(screen.getByRole('tab', { name: /접수/ })).toHaveTextContent('11');

    answer();
    // 실패 화면의 「다시 시도」가 아니라 새 탭 신고 행인지 이름으로 확인
    expect(
      await within(table()).findByRole('button', { name: '"기각된 댓글"' }, SLOW),
    ).toBeInTheDocument();
  });

  it('상세를 받지 못하면 「다시 시도」로 다시 받는다', async () => {
    let failing = true;
    serveDetail(1030, () => (failing ? fail(500, 'SERVER_ERROR') : bundleDetail()), {
      entries: BUNDLE_ENTRIES,
    });
    renderScreen();
    fireEvent.click(await screen.findByRole('button', { name: BUNDLE }, SLOW));
    // 받기 전에는 대상 종류를 몰라 제목이 일반 문구
    const dialog = await screen.findByRole('dialog', {}, SLOW);

    const retry = await within(dialog).findByRole('button', { name: '다시 시도' });
    failing = false;
    fireEvent.click(retry);

    expect(
      await within(dialog).findByRole('heading', { name: /번치 누적 신고/ }),
    ).toBeInTheDocument();
  });

  it('번치 누적 신고가 3건을 넘으면 「외 N건 더보기」를 두고, 자진 삭제 횟수가 있으면 함께 보인다', async () => {
    serveDetail(
      1030,
      () => bundleDetail({ accumulation: reportAccumulation({ selfDeletedCount: 2 }) }),
      { entries: BUNDLE_ENTRIES },
    );
    renderScreen();
    const dialog = await openDetail(BUNDLE, '번들 신고');

    expect(
      await within(dialog).findByRole('heading', { name: /번치 누적 신고/ }),
    ).toBeInTheDocument();
    expect(within(dialog).getByText('・ 신고 후 자진 삭제 2회')).toBeInTheDocument();
    // 회원・번치 관리의 그 번치 번들 신고 내역으로(주소는 AccumulationSection 테스트에서 확인)
    expect(within(dialog).getByRole('link', { name: /외 2건 더보기/ })).toBeInTheDocument();
  });

  it('응답에 번치 ID가 없으면 「외 N건 더보기」를, 자진 삭제가 0회면 그 문구를 두지 않는다', async () => {
    serveDetail(
      1030,
      () =>
        bundleReportDetail(
          1030,
          { reportCount: 3, unhandledCount: 3, accumulation: reportAccumulation() },
          { bunchId: null },
        ),
      { entries: BUNDLE_ENTRIES },
    );
    renderScreen();
    const dialog = await openDetail(BUNDLE, '번들 신고');

    expect(
      await within(dialog).findByRole('heading', { name: /번치 누적 신고/ }),
    ).toBeInTheDocument();
    expect(within(dialog).getByText('「베이글 공동구매」')).toBeInTheDocument();
    expect(within(dialog).queryByText(/외 2건 더보기/)).toBeNull();
    expect(within(dialog).queryByText(/자진 삭제/)).toBeNull();
  });
});
