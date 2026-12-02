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
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FAKE_DELAY_MS } from '@/api/fake';
import {
  getSpotDetail,
  getSpots,
  resetFakeSpots,
  saveSpotDraft,
  stopSpot,
} from '@/api/spots/fakeSpots';
import { spotsKeys } from '@/api/spots/keys';
import { createQueryClient } from '@/providers/queryClient';
import { formatFieldDate, quickPeriod } from '../../lib/spotForm';
import { validateSpotFormSearch } from '../../search';
import { SpotFormScreen } from './SpotFormScreen';
import { SpotRegisterScreen } from './SpotRegisterScreen';

let queryClient: QueryClient | null = null;
beforeEach(() => {
  resetFakeSpots();
});
afterEach(async () => {
  cleanup();
  await queryClient?.cancelQueries();
  queryClient?.clear();
  queryClient = null;
  // 취소 신호를 받지 않는 저장 요청이 다음 테스트의 초기화된 가짜 데이터를 바꾸지 않게 기다림
  await new Promise((resolve) => setTimeout(resolve, FAKE_DELAY_MS + 100));
});

const renderAt = (path: string, seed?: (_client: QueryClient) => void) => {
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
  const router = createRouter({
    routeTree: rootRoute.addChildren([
      adminRoute.addChildren([listRoute, registerRoute, editRoute]),
    ]),
    history: createMemoryHistory({ initialEntries: [path] }),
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
    const { start, end } = quickPeriod(2, new Date());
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
    const { items } = await getSpots({
      tab: 'active',
      field: 'name',
      q: '새 공방',
      sort: 'latest',
      page: 1,
      size: 10,
    });
    expect(items).toHaveLength(1);
  });

  it('임시저장하면 화면에 머물고, 다시 저장해도 같은 임시 저장을 고친다', async () => {
    const router = renderAt('/spots/new');
    await formReady();
    type('장소명', '임시 공방');
    fireEvent.click(button('임시저장'));
    await waitFor(() => expect(button('임시저장')).toBeDisabled());
    await waitFor(() => expect(button('임시저장')).toBeEnabled(), SLOW);
    type('한 줄 소개', '고친 소개');
    fireEvent.click(button('임시저장'));
    await waitFor(() => expect(button('임시저장')).toBeDisabled());
    await waitFor(() => expect(button('임시저장')).toBeEnabled(), SLOW);

    expect(router.state.location.pathname).toBe('/spots/new');
    // 처음 저장하면 주소에 임시 저장 ID를 남기고(뒤로 가기 기록은 늘리지 않음), 폼은 다시 그리지 않아 입력값 유지
    const { draft } = router.state.location.search as { draft?: string };
    expect(draft).toMatch(/^\d+$/);
    expect(router.history.length).toBe(1);
    expect(field('한 줄 소개')).toHaveValue('고친 소개');
    const { items } = await getSpots({
      tab: 'draft',
      field: 'name',
      q: '임시 공방',
      sort: 'latest',
      page: 1,
      size: 10,
    });
    expect(items.map((item) => item.intro)).toEqual(['고친 소개']);
  });

  it('만든 임시 저장 주소에서 빈 등록 주소로 옮기면 폼을 새로 시작한다', async () => {
    const router = renderAt('/spots/new');
    await formReady();
    type('장소명', '첫 공방');
    fireEvent.click(button('임시저장'));
    await waitFor(() => expect(router.state.location.search).toHaveProperty('draft'), SLOW);

    await router.navigate({ to: '/spots/new', search: {} });
    await waitFor(() => expect(field('장소명')).toHaveValue(''));
  });

  it('지난 노출 기간으로 저장한 임시 저장을 이어 쓰면 날짜를 비워 다시 고르게 한다', async () => {
    const daysAgo = (days: number, hours: number, minutes: number) => {
      const date = new Date();
      date.setDate(date.getDate() - days);
      date.setHours(hours, minutes, 0, 0);
      return date.toISOString();
    };
    const id = await saveSpotDraft(
      {
        photoUrl: 'data:image/png;base64,AA==',
        name: '지난 기간 공방',
        intro: '소개',
        tags: [],
        place: { id: 'place-x', name: '지난 기간 공방', address: '서울' },
        locationGuide: '역 앞',
        linkUrl: null,
        startAt: daysAgo(3, 0, 0),
        endAt: daysAgo(1, 23, 59),
      },
      null,
    );
    renderAt(`/spots/new?draft=${id}`);
    await waitFor(() => expect(field('장소명')).toHaveValue('지난 기간 공방'), SLOW);
    expect(screen.getByRole('combobox', { name: '노출 시작일' })).toHaveValue('');
    expect(screen.getByRole('combobox', { name: '노출 종료일' })).toHaveValue('');
    expect(button('등록하기')).toBeDisabled();
  });

  it('임시 저장 행에서 오면 저장한 값을 채워 이어서 작성한다', async () => {
    renderAt('/spots/new?draft=0008');
    await waitFor(() => expect(field('장소명')).toHaveValue('성수 보드게임 라운지'), SLOW);
    expect(field('위치 안내')).toHaveValue('성수역 도보 4분');
    expect(button('임시저장')).toBeEnabled();
  });
});

describe('SpotFormScreen 이어 쓰기 등록', () => {
  it('이어 쓴 임시 저장을 등록하면 등록 뒤 상세가 바뀌어도 폼을 내리지 않고 목록으로 한 번 간다', async () => {
    const router = renderAt('/spots/new?draft=0008');
    await waitFor(() => expect(field('장소명')).toHaveValue('성수 보드게임 라운지'), SLOW);
    await uploadPhoto();
    fireEvent.click(button('1주'));
    fireEvent.click(button('등록하기'));
    const dialog = await screen.findByRole('alertdialog', { name: '번치 스팟을 등록할까요?' });
    fireEvent.click(within(dialog).getByRole('button', { name: '예' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/spots'), SLOW);
    expect(router.history.length).toBe(2);
    expect((await getSpotDetail('0008')).status).toBe('active');
  });
});

describe('SpotFormScreen 수정', () => {
  it('노출 중지한 스팟은 종료일을 바꾸지 않고 고치면 종료로 남는다', async () => {
    // #S-0009: 노출 예정에서 중지해 미래 기간이 남은 모퉁이 서가
    await stopSpot('0009');
    const router = renderAt('/spots/0009/edit');
    await waitFor(() => expect(field('장소명')).toHaveValue('모퉁이 서가'), SLOW);
    type('한 줄 소개', '조용한 북카페');
    fireEvent.click(button('수정하기'));
    await waitFor(() => expect(router.state.location.pathname).toBe('/spots'), SLOW);
    expect((await getSpotDetail('0009')).status).toBe('ended');
  });

  it('종료된 스팟도 고칠 수 있고, 기간을 오늘 이후로 바꾸면 다시 노출 중이 된다', async () => {
    // #S-0007: 기간이 끝난 을지로 LP바
    const router = renderAt('/spots/0007/edit');
    await waitFor(() => expect(field('장소명')).toHaveValue('을지로 LP바'), SLOW);
    fireEvent.click(button('1주'));
    fireEvent.click(button('수정하기'));
    await waitFor(() => expect(router.state.location.pathname).toBe('/spots'), SLOW);
    expect((await getSpotDetail('0007')).status).toBe('active');
  });

  it('상세 캐시가 있어도 다시 받은 최신 값으로 폼을 채운다', async () => {
    const latest = await getSpotDetail('0012');
    renderAt('/spots/0012/edit', (client) =>
      client.setQueryData(spotsKeys.detail('0012'), { ...latest, intro: '낡은 소개' }),
    );
    await waitFor(() => expect(field('한 줄 소개')).toHaveValue('도자기 원데이 클래스'), SLOW);
  });

  it('노출 중인 스팟은 시작일과 빠른 선택을 막고, 수정하면 변경 이력을 남기고 목록으로 간다', async () => {
    const router = renderAt('/spots/0012/edit');
    await waitFor(() => expect(field('장소명')).toHaveValue('플로디스튜디오'), SLOW);
    expect(screen.getByRole('heading', { name: '번치 스팟 수정', level: 1 })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '임시저장' })).toBeNull();
    expect(screen.getByRole('combobox', { name: '노출 시작일' })).toBeDisabled();
    expect(button('1주')).toBeDisabled();

    expect(screen.getByRole('img', { name: '올린 대표 사진' })).toBeInTheDocument();
    type('한 줄 소개', '도자기 클래스');
    fireEvent.click(button('수정하기'));
    await waitFor(() => expect(router.state.location.pathname).toBe('/spots'), SLOW);

    const spot = await getSpotDetail('0012');
    expect(spot.intro).toBe('도자기 클래스');
    expect(spot.history[0]?.detail).toContain(
      "한 줄 소개 '도자기 원데이 클래스' → '도자기 클래스'",
    );
  });
});
