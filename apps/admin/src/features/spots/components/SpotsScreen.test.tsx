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
import { FAKE_DELAY_MS } from '@/test/fake';
import { resetFakeSpots } from '@/test/fakes/spots';
import { validateSpotFormSearch, validateSpotsSearch } from '../search';
import { SpotsScreen } from './SpotsScreen';

vi.mock('@/api/spots/api', () => import('@/test/fakes/spots'));
vi.mock('@/api/places/api', () => import('@/test/fakes/places'));

// 한 페이지에 임시 데이터 12개가 다 들어가는 창 높이
const TALL_WINDOW = 2000;

beforeEach(() => {
  resetFakeSpots();
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: TALL_WINDOW });
});
let queryClient: QueryClient | null = null;
afterEach(async () => {
  cleanup();
  await queryClient?.cancelQueries();
  queryClient?.clear();
  queryClient = null;
  // 취소 신호를 받지 않는 중지 요청이 다음 테스트의 초기화된 가짜 데이터를 바꾸지 않게 가짜 요청 시간만큼 기다림
  await new Promise((resolve) => setTimeout(resolve, FAKE_DELAY_MS + 100));
});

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

describe('SpotsScreen', () => {
  it('처음에는 전체 탭 최신순 목록과 탭별 건수를 보여 준다', async () => {
    renderScreen();
    expect(await screen.findByRole('button', { name: '플로디스튜디오' }, SLOW)).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /전체/ })).toHaveTextContent('12');
    expect(screen.getByRole('tab', { name: /노출 중/ })).toHaveTextContent('3');
    expect(screen.getByRole('tab', { name: /노출 예정/ })).toHaveTextContent('1');
    expect(screen.getByRole('tab', { name: /임시 저장/ })).toHaveTextContent('2');
    expect(screen.getByRole('tab', { name: /종료/ })).toHaveTextContent('6');
    expect(screen.getByRole('status')).toHaveTextContent('12개');
    expect(screen.getByRole('button', { name: '번치 스팟 등록' })).toBeEnabled();
  });

  it('「번치 스팟 등록」은 빈 등록 화면, 임시 저장 행은 그 값으로 이어 쓰는 등록 화면으로 간다', async () => {
    const router = renderScreen();
    fireEvent.click(await screen.findByRole('button', { name: '번치 스팟 등록' }, SLOW));
    await waitFor(() => expect(router.state.location.pathname).toBe('/spots/new'));
    expect(router.state.location.search).toEqual({});
    cleanup();

    const next = renderScreen();
    // 임시 저장(성수 보드게임 라운지, #S-0008)은 상세 대신 등록 화면으로
    fireEvent.click(await screen.findByRole('button', { name: '성수 보드게임 라운지' }, SLOW));
    await waitFor(() => expect(next.state.location.pathname).toBe('/spots/new'));
    expect(next.state.location.search).toEqual({ draft: '0008' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('검색어가 있는데 0건이면 탭을 바꿔도 검색 결과 없음 문구를 보인다', async () => {
    const router = renderScreen('/spots?q=없는장소');
    expect(
      await screen.findByText('검색 결과가 없어요. 다시 확인해주세요.', {}, SLOW),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /노출 예정/ }));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ tab: 'scheduled' }));
    expect(screen.getByText('검색 결과가 없어요. 다시 확인해주세요.')).toBeInTheDocument();
  });

  it('검색어 없이 탭이 0건이면 탭 문구를 보인다', async () => {
    renderScreen('/spots?tab=scheduled');
    // 노출 예정은 모퉁이 서가 하나뿐이라 중지하면 0건
    const dialog = await openDetail('모퉁이 서가');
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
    renderScreen('/spots?field=location&q=성수역');
    // 위치 안내에 「성수역」: 성수 보드게임 라운지(임시 저장)·성수 캔들 공방
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('2개'), SLOW);
    expect(rowButtons()).toEqual(['성수 보드게임 라운지', '성수 캔들 공방']);
    cleanup();

    renderScreen('/spots?field=location&q=플로디');
    expect(
      await screen.findByText('검색 결과가 없어요. 다시 확인해주세요.', {}, SLOW),
    ).toBeInTheDocument();
    cleanup();

    renderScreen('/spots?field=name&q=플로디');
    expect(await screen.findByRole('button', { name: '플로디스튜디오' }, SLOW)).toBeInTheDocument();
  });

  it('노출 중 상세는 성과·등록 정보·변경 이력을 보이고, 노출 중지하면 종료로 바꾼다', async () => {
    renderScreen();
    const dialog = await openDetail('플로디스튜디오');
    expect(within(dialog).getByText('#S-0012')).toBeInTheDocument();
    expect(await within(dialog).findByText('12,480', {}, SLOW)).toBeInTheDocument();
    expect(within(dialog).getByText('노출 대비 0.03%')).toBeInTheDocument();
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
    await waitFor(() => expect(within(dialog).getByText('종료')).toBeInTheDocument(), SLOW);
    expect(within(dialog).queryByRole('button', { name: '노출 중지하기' })).toBeNull();
    await waitFor(() =>
      expect(screen.getByRole('tab', { name: /종료/, hidden: true })).toHaveTextContent('7'),
    );
  });

  it('상세의 「수정하기」는 그 스팟의 수정 화면으로 간다', async () => {
    const router = renderScreen();
    const dialog = await openDetail('플로디스튜디오');
    fireEvent.click(await within(dialog).findByRole('button', { name: '수정하기' }, SLOW));
    await waitFor(() => expect(router.state.location.pathname).toBe('/spots/0012/edit'));
  });

  it('노출 예정 상세는 성과 대신 안내 문구를 보인다', async () => {
    renderScreen();
    const dialog = await openDetail('모퉁이 서가');
    expect(
      await within(dialog).findByText('노출이 시작되면 성과가 보여요.', {}, SLOW),
    ).toBeInTheDocument();
    expect(within(dialog).getByText('변경 이력이 없어요.')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: '노출 중지하기' })).toBeInTheDocument();
  });

  it('종료된 스팟은 노출 중지·수정하기 버튼이 없다(기능명세 9.4.13 로직 4)', async () => {
    renderScreen();
    const dialog = await openDetail('을지로 LP바');
    expect(await within(dialog).findByText('30,210', {}, SLOW)).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: '노출 중지하기' })).toBeNull();
    expect(within(dialog).queryByRole('button', { name: '수정하기' })).toBeNull();
  });
});
