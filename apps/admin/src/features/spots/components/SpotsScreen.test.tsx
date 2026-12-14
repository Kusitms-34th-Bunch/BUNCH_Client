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
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '@/providers/queryClient';
import { fail, installFetchServer, type FetchServer } from '@/test/fetchServer';
import {
  boardGameDraftSpot,
  cornerBooksSpot,
  flodySpot,
  kstDay,
  lpBarSpot,
  spotList,
} from '@/test/fixtures/spots';
import { validateSpotFormSearch, validateSpotsSearch } from '../search';
import { SpotsScreen } from './SpotsScreen';

// 한 페이지 행 수가 넉넉하게 고정되는 창 높이
const TALL_WINDOW = 2000;

let server: FetchServer;
let queryClient: QueryClient | null = null;
// 「오늘」을 한국 시간 낮 12시로 고정(자정을 걸쳐 픽스처와 기대값의 날짜가 어긋나지 않게). 타이머는 실제 그대로
const NOW = new Date('2026-12-03T03:00:00Z');
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  server = installFetchServer();
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: TALL_WINDOW });
});
afterEach(async () => {
  vi.useRealTimers();
  cleanup();
  await queryClient?.cancelQueries();
  queryClient?.clear();
  queryClient = null;
  expect(server.unhandled).toEqual([]);
  vi.unstubAllGlobals();
});

type ServerSpot = ReturnType<typeof flodySpot>;

const serveList = (respond: (search: Record<string, string>) => unknown) =>
  server.on('GET', 'v1/admin/spots', ({ searchParams }) => respond(searchParams));

const serveDetails = (spots: () => ServerSpot[]) =>
  server.on(
    'GET',
    'v1/admin/spots/:id',
    ({ params }) =>
      spots().find((spot) => String(spot.id) === params.id) ?? fail(404, 'RESOURCE_001'),
  );

// 전체 탭 기본 목록: 노출 중·노출 예정·임시 저장·종료 하나씩
const defaultSpots = () => [flodySpot(), cornerBooksSpot(), boardGameDraftSpot(), lpBarSpot()];
const serveDefault = () => {
  serveList(() => spotList(defaultSpots(), { totalCount: 12 }));
  serveDetails(defaultSpots);
};

const listCalls = () => server.callsTo('GET', 'v1/admin/spots').map((call) => call.searchParams);

// 실제 route와 같은 id(/_admin/spots)로 만들어 getRouteApi가 같은 route를 찾게 함
const renderScreen = (path = '/spots') => {
  const rootRoute = createRootRoute({ component: Outlet });
  const adminRoute = createRoute({
    getParentRoute: () => rootRoute,
    id: '_admin',
    component: Outlet,
  });
  const spotsRoute = createRoute({
    getParentRoute: () => adminRoute,
    path: 'spots',
    validateSearch: validateSpotsSearch,
    component: SpotsScreen,
  });
  // 등록·수정 화면은 이동만 확인(화면은 SpotFormScreen.test)
  const registerRoute = createRoute({
    getParentRoute: () => adminRoute,
    path: 'spots/new',
    validateSearch: validateSpotFormSearch,
    component: () => null,
  });
  const editRoute = createRoute({
    getParentRoute: () => adminRoute,
    path: 'spots/$spotId/edit',
    component: () => null,
  });
  const router = createRouter({
    routeTree: rootRoute.addChildren([
      adminRoute.addChildren([spotsRoute, registerRoute, editRoute]),
    ]),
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

const SLOW = { timeout: 3000 };
const table = () => screen.getByRole('table', { name: '번치 스팟 목록' });
const rowButtons = () =>
  within(table())
    .queryAllByRole('button')
    .map((button) => button.textContent);
const openDetail = async (name: string) => {
  fireEvent.click(await screen.findByRole('button', { name }, SLOW));
  return screen.findByRole('dialog', { name }, SLOW);
};

/** 건수 상태 영역(검색 폼의 확인 중 상태 영역과 구분) */
const summary = () =>
  screen.getAllByRole('status').find((element) => element.textContent?.startsWith('전체'));

describe('SpotsScreen', () => {
  it('처음에는 전체 탭 최신순 목록과 탭별 건수를 보여 준다', async () => {
    serveDefault();
    renderScreen();
    expect(await screen.findByRole('button', { name: '플로디스튜디오' }, SLOW)).toBeInTheDocument();
    expect(listCalls()[0]).toMatchObject({
      status: 'ALL',
      searchField: 'ALL',
      sort: 'LATEST',
      page: '1',
    });
    expect(listCalls()[0]).not.toHaveProperty('query');
    expect(screen.getByRole('tab', { name: /전체/ })).toHaveTextContent('12');
    expect(screen.getByRole('tab', { name: /노출 중/ })).toHaveTextContent('3');
    expect(screen.getByRole('tab', { name: /노출 예정/ })).toHaveTextContent('1');
    expect(screen.getByRole('tab', { name: /임시 저장/ })).toHaveTextContent('2');
    expect(screen.getByRole('tab', { name: /종료/ })).toHaveTextContent('6');
    expect(summary()).toHaveTextContent('12개');
    expect(screen.getByRole('button', { name: '번치 스팟 등록' })).toBeEnabled();
  });

  it('목록을 받지 못하면 「다시 시도」를 두고, 다시 받는 동안에도 버튼(초점)을 지킨 뒤 받으면 목록을 보인다', async () => {
    let failing = true;
    let answer = () => {};
    serveList(() =>
      failing
        ? fail(500, 'SERVER_ERROR')
        : new Promise((resolve) => {
            answer = () => resolve(spotList(defaultSpots(), { totalCount: 12 }));
          }),
    );
    renderScreen();

    const retry = await screen.findByRole('button', { name: '다시 시도' }, SLOW);
    expect(screen.getByText('정보를 불러오지 못했어요')).toBeInTheDocument();
    failing = false;
    retry.focus();
    fireEvent.click(retry);

    await waitFor(() => expect(retry).toHaveAttribute('aria-busy', 'true'));
    expect(retry).toHaveFocus();
    answer();
    expect(await screen.findByRole('button', { name: '플로디스튜디오' }, SLOW)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '다시 시도' })).toBeNull();
  });

  it('탭을 바꿨는데 실패하면 이전 탭 행을 숨기고, 다시 받는 동안(이전 값을 대신 받아도) 버튼을 지킨다', async () => {
    let failing = true;
    let answer = () => {};
    serveList((search) => {
      if (search.status !== 'LIVE') return spotList(defaultSpots(), { totalCount: 12 });
      return failing
        ? fail(500, 'SERVER_ERROR')
        : new Promise((resolve) => {
            answer = () => resolve(spotList([flodySpot()], { totalCount: 1 }));
          });
    });
    renderScreen();
    expect(await screen.findByRole('button', { name: '모퉁이 서가' }, SLOW)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /노출 중/ }));
    const retry = await screen.findByRole('button', { name: '다시 시도' }, SLOW);
    expect(screen.queryByRole('button', { name: '모퉁이 서가' })).toBeNull();
    failing = false;
    retry.focus();
    fireEvent.click(retry);

    await waitFor(() => expect(retry).toHaveAttribute('aria-busy', 'true'));
    expect(retry).toHaveFocus();
    expect(screen.queryByRole('button', { name: '모퉁이 서가' })).toBeNull();
    answer();
    expect(await screen.findByRole('button', { name: '플로디스튜디오' }, SLOW)).toBeInTheDocument();
  });

  it('「번치 스팟 등록」은 빈 등록 화면, 임시 저장 행은 그 값으로 이어 쓰는 등록 화면으로 간다', async () => {
    serveDefault();
    const router = renderScreen('/spots?sort=oldest');
    fireEvent.click(await screen.findByRole('button', { name: '번치 스팟 등록' }, SLOW));
    await waitFor(() => expect(router.state.location.pathname).toBe('/spots/new'));
    expect(router.state.location.search).toEqual({});
    // 등록을 마치면 돌아올 목록 조건은 주소가 아닌 이동 기록에
    expect(router.state.location.state.spotsListSearch).toMatchObject({ sort: 'oldest' });
    cleanup();

    const next = renderScreen();
    // 임시 저장(성수 보드게임 라운지, #S-0008)은 상세 대신 등록 화면으로
    fireEvent.click(await screen.findByRole('button', { name: '성수 보드게임 라운지' }, SLOW));
    await waitFor(() => expect(next.state.location.pathname).toBe('/spots/new'));
    expect(next.state.location.search).toEqual({ draft: '8' });
    expect(next.state.location.state.spotsListSearch).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('검색어가 있는데 0건이면 탭을 바꿔도 검색 결과 없음 문구를 보인다', async () => {
    serveList(() => spotList([], { totalCount: 0 }));
    const router = renderScreen('/spots?q=없는장소');
    expect(
      await screen.findByText('검색 결과가 없어요. 다시 확인해주세요.', {}, SLOW),
    ).toBeInTheDocument();
    expect(listCalls()[0]).toMatchObject({ status: 'ALL', query: '없는장소' });

    fireEvent.click(screen.getByRole('tab', { name: /노출 예정/ }));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ tab: 'scheduled' }));
    await waitFor(() =>
      expect(listCalls()).toContainEqual(
        expect.objectContaining({ status: 'SCHEDULED', query: '없는장소' }),
      ),
    );
    expect(screen.getByText('검색 결과가 없어요. 다시 확인해주세요.')).toBeInTheDocument();
  });

  it('검색어 없이 탭이 0건이면 탭 문구를 보인다', async () => {
    // 노출 예정은 모퉁이 서가 하나뿐이라 중지하면 0건
    let stopped = false;
    const corner = () => (stopped ? cornerBooksSpot({ status: 'ENDED' }) : cornerBooksSpot());
    serveList(() =>
      stopped
        ? spotList([], { tabCounts: { scheduled: 0, ended: 7 } })
        : spotList([corner()], { totalCount: 1 }),
    );
    serveDetails(() => [corner()]);
    server.on('POST', 'v1/admin/spots/:id/stop', () => {
      stopped = true;
      return null;
    });
    renderScreen('/spots?tab=scheduled');
    const dialog = await openDetail('모퉁이 서가');
    expect(listCalls()[0]).toMatchObject({ status: 'SCHEDULED' });
    fireEvent.click(await within(dialog).findByRole('button', { name: '노출 중지하기' }, SLOW));
    const confirm = await screen.findByRole('alertdialog', { name: '노출을 중지할까요?' });
    fireEvent.click(within(confirm).getByRole('button', { name: '중지하기' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), SLOW);
    fireEvent.click(within(dialog).getByRole('button', { name: '닫기' }));

    expect(
      await screen.findByText('노출 예정인 번치 스팟이 없어요.', {}, SLOW),
    ).toBeInTheDocument();
  });

  it('조회 조건이 위치 안내면 위치 안내로만, 장소명이면 장소명으로만 찾는다', async () => {
    const candle = lpBarSpot({ id: 2, name: '성수 캔들 공방', locationGuide: '성수역 도보 6분' });
    const results: Record<string, ServerSpot[]> = {
      'LOCATION_GUIDE|성수역': [boardGameDraftSpot(), candle],
      'LOCATION_GUIDE|플로디': [],
      'NAME|플로디': [flodySpot()],
    };
    serveList(({ searchField, query }) => spotList(results[`${searchField}|${query}`] ?? []));

    renderScreen('/spots?field=location&q=성수역');
    // 위치 안내에 「성수역」: 성수 보드게임 라운지(임시 저장)·성수 캔들 공방
    await waitFor(() => expect(summary()).toHaveTextContent('2개'), SLOW);
    expect(rowButtons()).toEqual(['성수 보드게임 라운지', '성수 캔들 공방']);
    cleanup();

    renderScreen('/spots?field=location&q=플로디');
    expect(
      await screen.findByText('검색 결과가 없어요. 다시 확인해주세요.', {}, SLOW),
    ).toBeInTheDocument();
    cleanup();

    renderScreen('/spots?field=name&q=플로디');
    expect(await screen.findByRole('button', { name: '플로디스튜디오' }, SLOW)).toBeInTheDocument();
    expect(new Set(listCalls().map(({ searchField, query }) => `${searchField}|${query}`))).toEqual(
      new Set(Object.keys(results)),
    );
  });

  it('노출 중 상세는 성과·등록 정보·변경 이력을 보이고, 노출 중지하면 종료로 바꾼다', async () => {
    let stopped = false;
    const flody = () =>
      stopped ? flodySpot({ status: 'ENDED', endDate: kstDay(0) }) : flodySpot();
    serveList(() =>
      spotList([flody()], { totalCount: 12, tabCounts: stopped ? { live: 2, ended: 7 } : {} }),
    );
    serveDetails(() => [flody()]);
    server.on('POST', 'v1/admin/spots/:id/stop', () => {
      stopped = true;
      return null;
    });
    renderScreen();
    const dialog = await openDetail('플로디스튜디오');
    expect(within(dialog).getByText('#S-0012')).toBeInTheDocument();
    expect(await within(dialog).findByText('12,480', {}, SLOW)).toBeInTheDocument();
    // 하루평균·비율은 서버 값 그대로(비율은 퍼센트 값의 표시 형식만 화면이 맡음), 카드마다 확인
    const card = (label: string) =>
      within(dialog).getByText(label, { selector: 'dt' }).closest('dl') as HTMLElement;
    expect(within(card('노출')).getByText('하루평균 1,400회')).toBeInTheDocument();
    expect(within(card('콕한 번치')).getByText('노출 대비 1.5%')).toBeInTheDocument();
    expect(within(card('사진 클릭 (링크 이동)')).getByText('노출 대비 2.9%')).toBeInTheDocument();
    expect(within(card('숨김')).getByText('노출 대비 0.03%')).toBeInTheDocument();
    expect(within(dialog).getByText('서울 성동구 서울숲2길 32-14 2층')).toBeInTheDocument();
    const link = within(dialog).getByRole('link', { name: /flody\.studio\/oneday/ });
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(link).toHaveAccessibleName(/새 탭에서 열림/);
    expect(within(dialog).getByText('수정')).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: '노출 중지하기' }));
    const confirm = await screen.findByRole('alertdialog', { name: '노출을 중지할까요?' });
    fireEvent.click(within(confirm).getByRole('button', { name: '중지하기' }));

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), SLOW);
    expect(server.callsTo('POST', 'v1/admin/spots/12/stop')).toHaveLength(1);
    await waitFor(() => expect(within(dialog).getByText('종료')).toBeInTheDocument(), SLOW);
    expect(within(dialog).queryByRole('button', { name: '노출 중지하기' })).toBeNull();
    await waitFor(() =>
      expect(screen.getByRole('tab', { name: /종료/, hidden: true })).toHaveTextContent('7'),
    );
  });

  it('상세의 「수정하기」는 그 스팟의 수정 화면으로 간다', async () => {
    serveDefault();
    const router = renderScreen('/spots?sort=oldest');
    const dialog = await openDetail('플로디스튜디오');
    fireEvent.click(await within(dialog).findByRole('button', { name: '수정하기' }, SLOW));
    await waitFor(() => expect(router.state.location.pathname).toBe('/spots/12/edit'));
    expect(router.state.location.state.spotsListSearch).toMatchObject({ sort: 'oldest' });
  });

  it('노출 예정 상세는 성과 대신 안내 문구를 보인다', async () => {
    serveDefault();
    renderScreen();
    const dialog = await openDetail('모퉁이 서가');
    expect(
      await within(dialog).findByText('노출이 시작되면 성과가 보여요.', {}, SLOW),
    ).toBeInTheDocument();
    expect(within(dialog).getByText('변경 이력이 없어요.')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: '노출 중지하기' })).toBeInTheDocument();
  });

  it('종료된 스팟은 노출 중지·수정하기 버튼이 없다(기능명세 9.4.13 로직 4)', async () => {
    serveDefault();
    renderScreen();
    const dialog = await openDetail('을지로 LP바');
    expect(await within(dialog).findByText('30,210', {}, SLOW)).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: '노출 중지하기' })).toBeNull();
    expect(within(dialog).queryByRole('button', { name: '수정하기' })).toBeNull();
  });
});
