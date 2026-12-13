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
import { spotsKeys } from '@/api/spots/keys';
import { toSpotDetail } from '@/api/spots/mappers';
import { spotDetailSchema } from '@/api/spots/schemas';
import { kstToday, toDateString } from '@/lib/calendarDate';
import { createQueryClient } from '@/providers/queryClient';
import { fail, installFetchServer, type FetchServer } from '@/test/fetchServer';
import { boardGameDraftSpot, flodySpot, kstDay, lpBarSpot } from '@/test/fixtures/spots';
import { formatFieldDate, quickPeriod } from '../../lib/spotForm';
import { validateSpotFormSearch } from '../../search';
import { SpotFormScreen } from './SpotFormScreen';
import { SpotRegisterScreen } from './SpotRegisterScreen';

// BFF 장소 검색 응답(`GET places/search`, places/schemas.ts)
const PLACES = {
  places: [
    {
      provider: 'kakao',
      externalId: 'place-flody-yeonnam',
      name: '플로디스튜디오 연남점',
      category: '공방',
      address: '서울 마포구 연남로 12, 2층',
    },
    {
      provider: 'kakao',
      externalId: 'place-flody-seongsu',
      name: '플로디스튜디오 성수점',
      category: '공방',
      address: '서울 성동구 서울숲2길 32-14 2층',
    },
  ],
};

let server: FetchServer;
let queryClient: QueryClient | null = null;
// 「오늘」을 한국 시간 낮 12시로 고정(자정을 걸쳐 픽스처와 기대값의 날짜가 어긋나지 않게). 타이머는 실제 그대로
const NOW = new Date('2026-12-03T03:00:00Z');
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  server = installFetchServer();
  server.on('GET', 'places/search', () => PLACES);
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

const serveDetail = (spot: () => ServerSpot) =>
  server.on('GET', 'v1/admin/spots/:id', ({ params }) =>
    String(spot().id) === params.id ? spot() : fail(404, 'RESOURCE_001'),
  );

// 저장 요청(multipart)의 spot 파트 JSON
const spotPart = async (body: unknown) => {
  const part = (body as FormData | undefined)?.get?.('spot');
  if (!(part instanceof Blob)) throw new Error('spot 파트 없음');
  return JSON.parse(await part.text()) as Record<string, unknown>;
};
const photoPart = (body: unknown) => (body as FormData).get('photo');

// 테스트가 응답 시점을 정하는 지연
const deferred = () => {
  let resolve = () => {};
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};

// 목록에서 열었을 때 이동 기록에 남는 값(listReturn.ts)
type EntryState = { spotsListSearch?: unknown };

const renderAt = (path: string, seed?: (_client: QueryClient) => void, state?: EntryState) => {
  const rootRoute = createRootRoute({ component: Outlet });
  const adminRoute = createRoute({
    getParentRoute: () => rootRoute,
    id: '_admin',
    component: Outlet,
  });
  const listRoute = createRoute({
    getParentRoute: () => adminRoute,
    path: 'spots',
    component: () => <p>목록</p>,
  });
  const registerRoute = createRoute({
    getParentRoute: () => adminRoute,
    path: 'spots/new',
    validateSearch: validateSpotFormSearch,
    component: function Register() {
      const { draft } = registerRoute.useSearch();
      return <SpotRegisterScreen draft={draft ?? null} />;
    },
  });
  const editRoute = createRoute({
    getParentRoute: () => adminRoute,
    path: 'spots/$spotId/edit',
    component: function Edit() {
      const { spotId } = editRoute.useParams();
      return <SpotFormScreen kind="edit" spotId={spotId} />;
    },
  });
  const history = createMemoryHistory({ initialEntries: [path] });
  // 브라우저가 들고 있던 값이라 타입을 거치지 않고 그대로 넣음
  if (state) history.replace(path, state as Parameters<typeof history.replace>[1]);
  const router = createRouter({
    routeTree: rootRoute.addChildren([
      adminRoute.addChildren([listRoute, registerRoute, editRoute]),
    ]),
    history,
  });
  const client = createQueryClient({ queries: { retry: false } });
  queryClient = client;
  seed?.(client);
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
};

const SLOW = { timeout: 3000 };
// 목록에서 받아 둔 캐시(등록·수정에 성공하면 지움)
const LIST_KEY = spotsKeys.list({
  tab: 'all',
  field: 'all',
  q: '',
  sort: 'latest',
  page: 1,
  size: 6,
});
const formReady = () => screen.findByRole('button', { name: '임시저장' }, SLOW);
const button = (name: string) => screen.getByRole('button', { name });
const field = (name: string) => screen.getByRole('textbox', { name });
const type = (name: string, value: string) => fireEvent.change(field(name), { target: { value } });
const preview = () => screen.getByRole('article', { hidden: true });
const png = (name = 'spot.png', size = 1024) =>
  new File([new Uint8Array(size)], name, { type: 'image/png' });
const photoInput = () => document.querySelector<HTMLInputElement>('input[type="file"]')!;

const uploadPhoto = async (file = png()) => {
  fireEvent.change(photoInput(), { target: { files: [file] } });
  return screen.findByRole('img', { name: '올린 대표 사진' }, SLOW);
};

const choosePlace = async () => {
  await userEvent.setup().type(screen.getByRole('combobox', { name: '장소검색' }), '플로디');
  // 결과 이름은 검색어 부분을 따로 강조해 글자가 나뉘므로 결과 줄 전체 글자로 찾음
  const option = await waitFor(() => {
    const found = screen
      .getAllByRole('option')
      .find((item) => item.textContent?.startsWith('플로디스튜디오 연남점'));
    if (!found) throw new Error('결과 없음');
    return found;
  }, SLOW);
  fireEvent.click(option);
};

const fillRequired = async () => {
  await uploadPhoto();
  type('장소명', '새 공방');
  type('한 줄 소개', '원데이 클래스');
  await choosePlace();
  type('위치 안내', '합정역 도보 3분');
  fireEvent.click(button('1주'));
};

describe('SpotFormScreen 등록', () => {
  it('처음에는 두 버튼이 막혀 있고 미리보기는 빈 카드 글자, 입력하면 임시저장이 열리고 미리보기에 반영된다', async () => {
    renderAt('/spots/new');
    expect(
      await screen.findByRole('heading', { name: '번치 스팟 등록', level: 1 }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '번치 스팟 관리' })).toHaveAttribute('href', '/spots');
    expect(button('임시저장')).toBeDisabled();
    expect(button('등록하기')).toBeDisabled();
    expect(within(preview()).getByText('장소명')).toBeInTheDocument();
    expect(screen.getByText('사진을 올리면 여기에 보여요')).toBeInTheDocument();

    type('장소명', '플로디스튜디오');
    expect(button('임시저장')).toBeEnabled();
    expect(button('등록하기')).toBeDisabled();
    expect(within(preview()).getByText('플로디스튜디오')).toBeInTheDocument();
    expect(screen.getByText('7/15')).toBeInTheDocument();
  });

  it('태그는 Enter로 만들고 빈 값·중복은 만들지 않으며, 4개면 입력란을 막고 칩을 누르면 지운다', async () => {
    renderAt('/spots/new');
    await formReady();
    const input = () => field('태그');
    const enter = (value: string) => {
      fireEvent.change(input(), { target: { value } });
      fireEvent.keyDown(input(), { key: 'Enter' });
    };
    enter('최대 4인');
    enter('   ');
    enter('최대 4인');
    expect(screen.getByText('1/4')).toBeInTheDocument();
    enter('예약 가능');
    enter('2인부터');
    enter('주차 가능');
    expect(input()).toBeDisabled();
    expect(within(preview()).getByText('주차 가능')).toBeInTheDocument();

    fireEvent.click(button('예약 가능 태그 지우기'));
    expect(screen.getByText('3/4')).toBeInTheDocument();
    expect(input()).toBeEnabled();
  });

  it('파일을 끌고 오는 동안 칸을 강조하고(형식은 놓을 때 확인), 안쪽을 지나도 유지하다 벗어나거나 놓으면 푼다', async () => {
    renderAt('/spots/new');
    await formReady();
    // 사진 칸(파일 입력을 품은 끌어다 놓기 영역)
    const zone = photoInput().parentElement!;
    const inner = screen.getByRole('button', { name: /대표사진/ });
    const dragging = (type: string, kind = 'file') => ({
      dataTransfer: { items: [{ kind, type }], files: [] },
    });

    fireEvent.dragEnter(zone, dragging('image/png'));
    expect(zone).toHaveAttribute('data-dragging');
    // 안쪽 버튼으로 들어갔다 나와도 칸 안이면 그대로
    fireEvent.dragEnter(inner, dragging('image/png'));
    fireEvent.dragLeave(inner);
    expect(zone).toHaveAttribute('data-dragging');
    fireEvent.dragLeave(zone);
    expect(zone).not.toHaveAttribute('data-dragging');

    // 형식이 맞지 않는 파일도 같은 강조(놓으면 형식 안내 문구)
    fireEvent.dragEnter(zone, dragging('application/pdf'));
    expect(zone).toHaveAttribute('data-dragging');
    fireEvent.drop(zone, { dataTransfer: { items: [], files: [] } });
    expect(zone).not.toHaveAttribute('data-dragging');
    // 놓은 뒤 다시 끌고 와도 처음처럼 강조
    fireEvent.dragEnter(zone, dragging('image/png'));
    expect(zone).toHaveAttribute('data-dragging');
    fireEvent.dragLeave(zone);

    // 파일이 아닌 것(글자)은 표시 없음
    fireEvent.dragEnter(zone, dragging('text/plain', 'string'));
    expect(zone).not.toHaveAttribute('data-dragging');
    fireEvent.dragLeave(zone);

    // 글자 뒤에 파일이 섞여 있으면 놓을 때 파일을 받으니 강조
    fireEvent.dragEnter(zone, {
      dataTransfer: {
        items: [
          { kind: 'string', type: 'text/plain' },
          { kind: 'file', type: 'image/png' },
        ],
        files: [],
      },
    });
    expect(zone).toHaveAttribute('data-dragging');
  });

  it('JPG·PNG 10MB 이하가 아니면 올리지 않고 오류를, 맞으면 썸네일을 보이고 지우면 처음으로 돌아간다', async () => {
    renderAt('/spots/new');
    await formReady();
    fireEvent.change(photoInput(), {
      target: { files: [new File(['x'], 'a.gif', { type: 'image/gif' })] },
    });
    expect(screen.getByRole('alert')).toHaveTextContent(
      'JPG・PNG 형식, 10MB 이하 사진만 올릴 수 있어요.',
    );
    fireEvent.change(photoInput(), { target: { files: [png('big.png', 10 * 1024 * 1024 + 1)] } });
    expect(screen.queryByRole('img', { name: '올린 대표 사진' })).toBeNull();

    await uploadPhoto();
    expect(screen.queryByRole('alert')).toBeNull();
    // 올리던 버튼이 사라져 초점은 지우기 버튼으로
    await waitFor(() => expect(button('대표 사진 지우기')).toHaveFocus());
    fireEvent.click(button('대표 사진 지우기'));
    expect(screen.queryByRole('img', { name: '올린 대표 사진' })).toBeNull();
    expect(button('대표사진 필수 사진을 끌어다 놓거나 클릭해서 올려요.')).toBeInTheDocument();
  });

  it('빠른 선택은 오늘부터 기간을 채우고 눌림으로, 날짜를 직접 바꾸면 눌림을 푼다', async () => {
    renderAt('/spots/new');
    await formReady();
    fireEvent.click(button('2주'));
    // 폼의 오늘은 한국 시간 날짜(CI는 UTC라 브라우저 날짜와 다를 수 있음)
    const { start, end } = quickPeriod(2, kstToday(new Date()));
    expect(screen.getByRole('combobox', { name: '노출 시작일' })).toHaveValue(
      formatFieldDate('00:00')(start),
    );
    expect(screen.getByRole('combobox', { name: '노출 종료일' })).toHaveValue(
      formatFieldDate('23:59')(end),
    );
    expect(button('2주')).toHaveAttribute('aria-pressed', 'true');

    const endField = screen.getByRole('combobox', { name: '노출 종료일' });
    const later = new Date(end);
    later.setDate(later.getDate() + 3);
    fireEvent.change(endField, { target: { value: formatFieldDate('23:59')(later) } });
    fireEvent.keyDown(endField, { key: 'Enter' });
    expect(button('2주')).toHaveAttribute('aria-pressed', 'false');
  });

  it('달력을 열면 어디서 열었든 맨 아래까지 스무스하게 내려가고, 내려가는 중 자리가 늘어나도 늘어난 맨 아래에서 멈춘다', async () => {
    renderAt('/spots/new');
    await formReady();
    // happy-dom은 높이를 재지 않아 직접 둠(화면 높이는 기본 innerHeight)
    const root = document.documentElement;
    const height = vi.spyOn(root, 'scrollHeight', 'get').mockReturnValue(3000);
    const scrollTo = vi.fn();
    vi.stubGlobal('scrollTo', scrollTo);
    // 중간에 실패해도 다음 테스트에 높이가 남지 않게 복원
    try {
      fireEvent.click(screen.getByRole('combobox', { name: '노출 시작일' }));
      // 달력은 기다리지 않고 바로 펼침
      expect(await screen.findByRole('dialog', { name: '노출 시작일 달력' })).toBeInTheDocument();
      // 내려가는 중 달력 자리가 400 늘어남
      height.mockReturnValue(3400);
      const bottom = 3400 - window.innerHeight;
      await waitFor(() =>
        expect(scrollTo).toHaveBeenLastCalledWith({ top: bottom, behavior: 'instant' }),
      );
      // 한 번에 뛰지 않고 조금씩 내려감(처음 위치와 맨 아래 사이를 지남)
      const tops = (scrollTo.mock.calls as [{ top: number }][]).map(([options]) => options.top);
      // 그 순간의 맨 아래로 바로 옮긴 값(늘기 전 맨 아래)은 중간으로 치지 않음
      const before = 3000 - window.innerHeight;
      expect(tops.some((top) => top > 0 && top < bottom && top !== before)).toBe(true);
    } finally {
      height.mockRestore();
      // 다음 테스트에 남지 않게 되돌림
      vi.unstubAllGlobals();
    }
  });

  it('맨 아래로 내려가는 중 사용자가 휠로 직접 스크롤하면 바로 멈춘다', async () => {
    renderAt('/spots/new');
    await formReady();
    const root = document.documentElement;
    const height = vi.spyOn(root, 'scrollHeight', 'get').mockReturnValue(3000);
    const scrollTo = vi.fn();
    vi.stubGlobal('scrollTo', scrollTo);
    try {
      fireEvent.click(screen.getByRole('combobox', { name: '노출 시작일' }));
      await screen.findByRole('dialog', { name: '노출 시작일 달력' });
      fireEvent.wheel(window);
      const calls = scrollTo.mock.calls.length;
      height.mockReturnValue(3400);
      // 멈춘 뒤에는 늘어난 맨 아래를 따라가지 않음
      await new Promise((resolve) => setTimeout(resolve, 200));
      expect(scrollTo.mock.calls.length).toBe(calls);
    } finally {
      height.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it('필수 항목이 모두 있어도 연결 링크 형식이 틀리면 등록하기를 막는다', async () => {
    renderAt('/spots/new');
    await formReady();
    await fillRequired();
    expect(button('등록하기')).toBeEnabled();
    type('연결링크', 'flody.studio');
    expect(button('등록하기')).toBeDisabled();
    type('연결링크', 'https://flody.studio/oneday');
    expect(button('등록하기')).toBeEnabled();
  });

  it('등록 확인창에서 기간을 다시 보여 주고, 「예」면 등록해 목록 전체 탭으로 간다', async () => {
    server.on('POST', 'v1/admin/spots', () => ({ id: 13 }));
    const router = renderAt('/spots/new');
    await formReady();
    await fillRequired();
    fireEvent.click(button('등록하기'));
    const dialog = await screen.findByRole('alertdialog', { name: '번치 스팟을 등록할까요?' });
    expect(dialog).toHaveTextContent('00:00부터');
    expect(dialog).toHaveTextContent('23:59까지 피드에 노출돼요. 노출 중에도 수정할 수 있어요.');

    fireEvent.click(within(dialog).getByRole('button', { name: '예' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/spots'), SLOW);
    expect(router.state.location.search).toEqual({});
    const [saved] = server.callsTo('POST', 'v1/admin/spots');
    // 노출 기간은 한국 시간 날짜 그대로
    const { start, end } = quickPeriod(1, kstToday(new Date()));
    expect(await spotPart(saved?.body)).toMatchObject({
      mode: 'REGISTER',
      name: '새 공방',
      introduction: '원데이 클래스',
      place: { provider: 'kakao', externalId: 'place-flody-yeonnam' },
      locationGuide: '합정역 도보 3분',
      startDate: toDateString(start),
      endDate: toDateString(end),
    });
    expect(photoPart(saved?.body)).toBeInstanceOf(File);
  });

  it('다른 탭·페이지에서 열어도 등록 뒤에는 전체 탭 1페이지로 가고, 낡은 목록 대신 새로 받게 목록 캐시를 지운다', async () => {
    server.on('POST', 'v1/admin/spots', () => ({ id: 13 }));
    const listKey = spotsKeys.list({
      tab: 'scheduled',
      field: 'all',
      q: '',
      sort: 'latest',
      page: 2,
      size: 6,
    });
    const router = renderAt(
      '/spots/new',
      (client) => client.setQueryData(listKey, { items: [], total: 0, pageCount: 1 }),
      { spotsListSearch: { tab: 'scheduled', page: 2 } },
    );
    await formReady();
    expect(screen.getByRole('link', { name: '번치 스팟 관리' })).toHaveAttribute(
      'href',
      '/spots?tab=scheduled&page=2',
    );
    await fillRequired();
    fireEvent.click(button('등록하기'));
    const dialog = await screen.findByRole('alertdialog', { name: '번치 스팟을 등록할까요?' });
    fireEvent.click(within(dialog).getByRole('button', { name: '예' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/spots'), SLOW);
    // 새 스팟이 맨 위에 보이게 기본 목록(경로 링크만 열었던 목록으로)
    expect(router.state.location.search).toEqual({});
    expect(queryClient?.getQueryData(listKey)).toBeUndefined();
  });

  it('등록에 실패하면 확인창·입력값과 목록 캐시를 그대로 둔다', async () => {
    server.on('POST', 'v1/admin/spots', () => fail(500, 'COMMON_001'));
    const router = renderAt('/spots/new', (client) =>
      client.setQueryData(LIST_KEY, { items: [], total: 0, pageCount: 1 }),
    );
    await formReady();
    await fillRequired();
    fireEvent.click(button('등록하기'));
    const dialog = await screen.findByRole('alertdialog', { name: '번치 스팟을 등록할까요?' });
    fireEvent.click(within(dialog).getByRole('button', { name: '예' }));

    await waitFor(() => expect(server.callsTo('POST', 'v1/admin/spots')).toHaveLength(1), SLOW);
    await waitFor(() => expect(within(dialog).getByRole('button', { name: '예' })).toBeEnabled());
    expect(router.state.location.pathname).toBe('/spots/new');
    expect(
      screen.getByRole('alertdialog', { name: '번치 스팟을 등록할까요?' }),
    ).toBeInTheDocument();
    // 확인창이 열린 동안 폼은 접근성 트리에서 가려져 값으로 찾음
    expect(screen.getByDisplayValue('새 공방')).toBeInTheDocument();
    expect(queryClient?.getQueryData(LIST_KEY)).toBeDefined();
  });

  it('이동 기록의 목록 조건 중 맞지 않는 값만 기본값으로 돌아간다', async () => {
    const router = renderAt('/spots/new', undefined, {
      spotsListSearch: { tab: 'hacked', page: -3, q: '<script>', sort: 'oldest' },
    });
    await formReady();
    fireEvent.click(screen.getByRole('link', { name: '번치 스팟 관리' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/spots'), SLOW);
    // 검색어는 글자로만 쓰여 그대로 두고, 맞지 않는 탭·페이지는 기본값(주소에서 빠짐)
    expect(router.state.location.search).toEqual({ q: '<script>', sort: 'oldest' });
  });

  it('임시저장하면 화면에 머물고, 다시 저장해도 같은 임시 저장을 고친다', async () => {
    const [first, second] = [deferred(), deferred()];
    server.on('POST', 'v1/admin/spots', async () => {
      await first.promise;
      return { id: 21 };
    });
    server.on('PUT', 'v1/admin/spots/:id', async ({ params }) => {
      await second.promise;
      return { id: Number(params.id) };
    });
    const router = renderAt('/spots/new', undefined, { spotsListSearch: { tab: 'draft' } });
    await formReady();
    type('장소명', '임시 공방');
    fireEvent.click(button('임시저장'));
    await waitFor(() => expect(button('임시저장')).toBeDisabled());
    first.resolve();
    await waitFor(() => expect(button('임시저장')).toBeEnabled(), SLOW);
    type('한 줄 소개', '고친 소개');
    fireEvent.click(button('임시저장'));
    await waitFor(() => expect(button('임시저장')).toBeDisabled());
    second.resolve();
    await waitFor(() => expect(button('임시저장')).toBeEnabled(), SLOW);

    expect(router.state.location.pathname).toBe('/spots/new');
    // 처음 저장하면 주소에 임시 저장 ID를 남기고(뒤로 가기 기록은 늘리지 않음), 폼은 다시 그리지 않아 입력값 유지
    expect(router.state.location.search).toEqual({ draft: '21' });
    expect(router.history.length).toBe(1);
    // 주소를 바꿔도 돌아갈 목록 조건은 남음
    expect(router.state.location.state.spotsListSearch).toEqual({ tab: 'draft' });
    expect(field('한 줄 소개')).toHaveValue('고친 소개');
    // 처음은 새로 만들고(POST), 다시 저장은 받은 ID의 임시 저장을 고침(PUT)
    const created = server.callsTo('POST', 'v1/admin/spots');
    const updated = server.callsTo('PUT', 'v1/admin/spots/:id');
    expect(created).toHaveLength(1);
    expect(await spotPart(created[0]?.body)).toMatchObject({ mode: 'DRAFT', name: '임시 공방' });
    expect(updated.map((call) => call.path)).toEqual(['v1/admin/spots/21']);
    expect(await spotPart(updated[0]?.body)).toMatchObject({
      mode: 'DRAFT',
      name: '임시 공방',
      introduction: '고친 소개',
    });
  });

  it('만든 임시 저장 주소에서 빈 등록 주소로 옮기면 폼을 새로 시작한다', async () => {
    server.on('POST', 'v1/admin/spots', () => ({ id: 22 }));
    const router = renderAt('/spots/new');
    await formReady();
    type('장소명', '첫 공방');
    fireEvent.click(button('임시저장'));
    await waitFor(() => expect(router.state.location.search).toHaveProperty('draft'), SLOW);

    await router.navigate({ to: '/spots/new', search: {} });
    await waitFor(() => expect(field('장소명')).toHaveValue(''));
  });

  it('지난 노출 기간으로 저장한 임시 저장을 이어 쓰면 날짜를 비워 다시 고르게 한다', async () => {
    serveDetail(() =>
      boardGameDraftSpot({
        id: 30,
        name: '지난 기간 공방',
        photoUrl: 'https://photo.test/spots/30.jpg',
        startDate: kstDay(-3),
        endDate: kstDay(-1),
      }),
    );
    renderAt('/spots/new?draft=30');
    await waitFor(() => expect(field('장소명')).toHaveValue('지난 기간 공방'), SLOW);
    expect(screen.getByRole('combobox', { name: '노출 시작일' })).toHaveValue('');
    expect(screen.getByRole('combobox', { name: '노출 종료일' })).toHaveValue('');
    expect(button('등록하기')).toBeDisabled();
  });

  it('임시 저장 행에서 오면 저장한 값을 채워 이어서 작성한다', async () => {
    serveDetail(() => boardGameDraftSpot());
    renderAt('/spots/new?draft=8');
    await waitFor(() => expect(field('장소명')).toHaveValue('성수 보드게임 라운지'), SLOW);
    expect(field('위치 안내')).toHaveValue('성수역 도보 4분');
    expect(button('임시저장')).toBeEnabled();
  });
});

describe('SpotFormScreen 이어 쓰기 등록', () => {
  it('이어 쓴 임시 저장을 등록하면 등록 뒤 상세가 바뀌어도 폼을 내리지 않고 목록으로 한 번 간다', async () => {
    let registered = false;
    serveDetail(() =>
      registered
        ? boardGameDraftSpot({ status: 'LIVE', startDate: kstDay(0), endDate: kstDay(6) })
        : boardGameDraftSpot(),
    );
    server.on('PUT', 'v1/admin/spots/:id', ({ params }) => {
      registered = true;
      return { id: Number(params.id) };
    });
    const router = renderAt('/spots/new?draft=8');
    await waitFor(() => expect(field('장소명')).toHaveValue('성수 보드게임 라운지'), SLOW);
    await uploadPhoto();
    fireEvent.click(button('1주'));
    fireEvent.click(button('등록하기'));
    const dialog = await screen.findByRole('alertdialog', { name: '번치 스팟을 등록할까요?' });
    fireEvent.click(within(dialog).getByRole('button', { name: '예' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/spots'), SLOW);
    expect(router.history.length).toBe(2);
    const [saved] = server.callsTo('PUT', 'v1/admin/spots/8');
    expect(await spotPart(saved?.body)).toMatchObject({ mode: 'REGISTER' });
  });
});

describe('SpotFormScreen 수정', () => {
  it('기간이 끝난 스팟은 수정 주소로 와도 고치지 못하고 목록으로 돌아간다(열었던 목록 조건으로)', async () => {
    serveDetail(() => lpBarSpot());
    const router = renderAt('/spots/7/edit', undefined, {
      spotsListSearch: { tab: 'ended', page: 2 },
    });
    await waitFor(() => expect(router.state.location.pathname).toBe('/spots'), SLOW);
    expect(router.state.location.search).toEqual({ tab: 'ended', page: 2 });
  });

  it('수정은 상세 다시 받기가 늦어도 저장 응답만으로 목록에 가며, 목록·그 스팟 상세 캐시를 지운다', async () => {
    // 저장 뒤 상세 다시 받기는 끝나지 않게 붙잡음(기다리면 목록으로 가지 못함)
    const refetch = deferred();
    let detailCalls = 0;
    server.on('GET', 'v1/admin/spots/:id', async () => {
      detailCalls += 1;
      if (detailCalls > 1) await refetch.promise;
      return flodySpot();
    });
    server.on('PUT', 'v1/admin/spots/:id', ({ params }) => ({ id: Number(params.id) }));
    const router = renderAt('/spots/12/edit', (client) =>
      client.setQueryData(LIST_KEY, { items: [], total: 0, pageCount: 1 }),
    );
    await waitFor(() => expect(field('장소명')).toHaveValue('플로디스튜디오'), SLOW);
    fireEvent.click(button('수정하기'));

    await waitFor(() => expect(router.state.location.pathname).toBe('/spots'), SLOW);
    expect(queryClient?.getQueryData(LIST_KEY)).toBeUndefined();
    expect(queryClient?.getQueryData(spotsKeys.detail('12'))).toBeUndefined();
    refetch.resolve();
  });

  it('노출을 중지한 스팟은 수정 주소로 와도 고치지 못하고 목록으로 돌아간다', async () => {
    // 노출 예정에서 중지해 기간이 남은 채 종료된 스팟
    serveDetail(() =>
      flodySpot({ id: 9, status: 'ENDED', startDate: kstDay(5), endDate: kstDay(35) }),
    );
    const next = renderAt('/spots/9/edit');
    await waitFor(() => expect(next.state.location.pathname).toBe('/spots'), SLOW);
  });

  it('상세 캐시가 있어도 다시 받은 최신 값으로 폼을 채운다', async () => {
    serveDetail(() => flodySpot());
    const cached = toSpotDetail(spotDetailSchema.parse(flodySpot()));
    renderAt('/spots/12/edit', (client) =>
      client.setQueryData(spotsKeys.detail('12'), { ...cached, intro: '낡은 소개' }),
    );
    await waitFor(() => expect(field('한 줄 소개')).toHaveValue('도자기 원데이 클래스'), SLOW);
  });

  it('노출 중인 스팟은 시작일과 빠른 선택을 막고, 수정하면 바뀐 값을 보내고 목록으로 간다', async () => {
    serveDetail(() => flodySpot());
    server.on('PUT', 'v1/admin/spots/:id', ({ params }) => ({ id: Number(params.id) }));
    const router = renderAt('/spots/12/edit', undefined, {
      spotsListSearch: { tab: 'active', page: 3 },
    });
    await waitFor(() => expect(field('장소명')).toHaveValue('플로디스튜디오'), SLOW);
    expect(screen.getByRole('heading', { name: '번치 스팟 수정', level: 1 })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '임시저장' })).toBeNull();
    expect(screen.getByRole('combobox', { name: '노출 시작일' })).toBeDisabled();
    expect(button('1주')).toBeDisabled();

    expect(screen.getByRole('img', { name: '올린 대표 사진' })).toBeInTheDocument();
    type('한 줄 소개', '도자기 클래스');
    fireEvent.click(button('수정하기'));
    await waitFor(() => expect(router.state.location.pathname).toBe('/spots'), SLOW);
    // 수정 화면을 연 목록 탭·페이지로 돌아감
    expect(router.state.location.search).toEqual({ tab: 'active', page: 3 });

    // 변경 이력은 서버가 만듦. 화면은 시작일을 그대로 두고 사진 없이(기존 사진 유지) 폼 전체를 보냄
    const [saved] = server.callsTo('PUT', 'v1/admin/spots/12');
    expect(await spotPart(saved?.body)).toMatchObject({
      mode: 'REGISTER',
      name: '플로디스튜디오',
      introduction: '도자기 클래스',
      startDate: flodySpot().startDate,
      endDate: flodySpot().endDate,
      removePhoto: false,
    });
    expect(photoPart(saved?.body)).toBeNull();
  });
});
