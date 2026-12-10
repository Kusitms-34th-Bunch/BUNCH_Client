import { act, renderHook, waitFor } from '@testing-library/react';
import { http } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mockDb } from '@/mocks/db';
import { MOCK_BUNCH_ID, MOCK_MEMBER_IDS, MOCK_PHOTO_IDS } from '@/mocks/db/seed';
import { fail, ok } from '@/mocks/lib/envelope';
import { server } from '@/mocks/server';
import { createQueryWrapper, createTestQueryClient } from '@/shared/query/testing';
import { photoBoxKeys } from '../queries/keys';
import { PHOTO_BOX_POLL_MS } from '../queries/photoLists';
import { usePhotoBox } from './usePhotoBox';

const renderPhotoBox = (options?: Parameters<typeof usePhotoBox>[1]) =>
  renderHook(() => usePhotoBox(undefined, options), {
    wrapper: createQueryWrapper(createTestQueryClient()),
  });

// 같은 QueryClient로 화면을 닫았다 다시 열어 목록 요청이 몇 번 갔는지 셈
const countPhotoListRequests = async (options?: Parameters<typeof usePhotoBox>[1]) => {
  let requests = 0;
  server.use(
    http.get('/api/bunches/:bunchId/photos', () => {
      requests += 1;
      return undefined;
    }),
  );
  const client = createTestQueryClient();
  const wrapper = createQueryWrapper(client);
  const first = renderHook(() => usePhotoBox(undefined, options), { wrapper });
  await waitFor(() => expect(first.result.current.state.kind).toBe('ready'));
  first.unmount();
  const afterFirst = requests;

  // 곧바로 다시 엶(30초가 지나지 않음)
  const second = renderHook(() => usePhotoBox(undefined, options), { wrapper });
  await waitFor(() => expect(second.result.current.state.kind).toBe('ready'));
  await new Promise((resolve) => setTimeout(resolve, 50));
  return { afterFirst, afterSecond: requests };
};

const readyData = (state: ReturnType<typeof usePhotoBox>['state']) => {
  if (state.kind !== 'ready') throw new Error(`state is ${state.kind}`);
  return state.data;
};

describe('usePhotoBox 목록 다시 받기', () => {
  it('사진함 화면은 곧바로 다시 열어도 목록을 다시 받아 다른 멤버의 변경을 반영한다', async () => {
    const { afterFirst, afterSecond } = await countPhotoListRequests({ progressive: true });

    expect(afterSecond).toBeGreaterThan(afterFirst);
  });

  it('번들·상세 같은 일반 사용은 30초 안에는 받아 둔 목록을 그대로 쓴다', async () => {
    const { afterFirst, afterSecond } = await countPhotoListRequests();

    expect(afterSecond).toBe(afterFirst);
  });
});

describe('usePhotoBox 머무는 동안 다시 받기', () => {
  afterEach(() => vi.useRealTimers());

  // 날짜 있는 사진 total장(100장씩 쪽), 날짜 모르는 사진 없음. total은 도중에 바꿀 수 있음
  const servePhotos = (list: {
    total: number;
    signed?: string;
    fail?: boolean;
    failNextPages?: boolean;
  }) => {
    const counts = { dated: 0, undated: 0 };
    server.use(
      http.get('/api/bunches/:bunchId/photos/undated', () => {
        counts.undated += 1;
        return ok({ totalCount: 0, photos: [], nextCursor: null });
      }),
      http.get('/api/bunches/:bunchId/photos', ({ request }) => {
        counts.dated += 1;
        if (list.fail) return fail(500, 'COMMON_500');
        const cursor = Number(new URL(request.url).searchParams.get('cursor') ?? 0);
        if (list.failNextPages && cursor > 0) return fail(500, 'COMMON_500');
        const count = Math.max(0, Math.min(100, list.total - cursor));
        return ok({
          totalCount: list.total,
          photos: Array.from({ length: count }, (_, index) => ({
            photoId: cursor + index + 1,
            thumbnailUrl: `https://example.com/${cursor + index}.jpg?sig=${list.signed ?? 'a'}`,
            capturedDate: '2026-11-01',
            uploaderIds: [MOCK_MEMBER_IDS.me],
            usedInDraftBundle: false,
          })),
          nextCursor: cursor + count < list.total ? String(cursor + count) : null,
        });
      }),
    );
    return counts;
  };

  const renderUntilAllPages = async (options?: Parameters<typeof usePhotoBox>[1]) => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { result } = renderPhotoBox(options);
    await waitFor(() => {
      const { state } = result.current;
      expect(state.kind === 'ready' && state.data.more === undefined).toBe(true);
    });
    return result;
  };

  it('사진함 화면은 20초마다 첫 쪽만 확인하고, 같으면 받은 쪽을 다시 받지 않는다', async () => {
    const counts = servePhotos({ total: 250 });
    await renderUntilAllPages({ progressive: true });
    const before = { ...counts };

    await vi.advanceTimersByTimeAsync(PHOTO_BOX_POLL_MS);

    expect(counts).toEqual({ dated: before.dated + 1, undated: before.undated + 1 });
  });

  it('사진함 화면은 첫 쪽의 개수가 바뀌면 그 목록을 처음부터 다시 받아 지워진 사진을 뺀다', async () => {
    const list = { total: 250 };
    const counts = servePhotos(list);
    const result = await renderUntilAllPages({ progressive: true });
    const before = { ...counts };

    list.total = 249;
    await vi.advanceTimersByTimeAsync(PHOTO_BOX_POLL_MS);

    // 확인 1건 + 3쪽 다시 받기
    await waitFor(() => expect(counts.dated).toBe(before.dated + 4));
    expect(counts.undated).toBe(before.undated + 1);
    await waitFor(() => expect(readyData(result.current.state).photos).toHaveLength(249));
  });

  it('사진함 화면은 첫 쪽의 주소가 새로 서명되면 목록을 다시 받아 만료 전에 주소를 바꾼다', async () => {
    const list = { total: 250, signed: 'a' };
    const counts = servePhotos(list);
    const result = await renderUntilAllPages({ progressive: true });
    const before = counts.dated;

    list.signed = 'b';
    await vi.advanceTimersByTimeAsync(PHOTO_BOX_POLL_MS);

    await waitFor(() => expect(counts.dated).toBe(before + 4));
    await waitFor(() => expect(readyData(result.current.state).photos[0]?.src).toContain('sig=b'));
  });

  it('사진함 화면은 첫 쪽 확인이 실패해도 받아 둔 목록을 그대로 둔다', async () => {
    const list = { total: 250, fail: false };
    servePhotos(list);
    const result = await renderUntilAllPages({ progressive: true });

    list.fail = true;
    await vi.advanceTimersByTimeAsync(PHOTO_BOX_POLL_MS);

    expect(result.current.state.kind).toBe('ready');
    expect(readyData(result.current.state).photos).toHaveLength(250);
    expect(result.current.stale).toBe(false);
  });

  it('사진함 화면은 첫 받기에 실패한 목록을 다음 주기에 다시 받아 복구한다', async () => {
    const list = { total: 250, fail: true };
    servePhotos(list);
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { result } = renderPhotoBox({ progressive: true });
    await waitFor(() => expect(result.current.state.kind).toBe('error'));

    list.fail = false;
    await vi.advanceTimersByTimeAsync(PHOTO_BOX_POLL_MS);

    await waitFor(() => expect(result.current.state.kind).toBe('ready'));
  });

  it('사진함 화면은 다시 받기에 실패한 목록을 첫 쪽이 같아도 다음 주기에 다시 받아 오래된 목록 안내를 푼다', async () => {
    const list = { total: 250, fail: false };
    servePhotos(list);
    const result = await renderUntilAllPages({ progressive: true });
    list.fail = true;
    await act(async () => {
      await expect(result.current.refresh()).rejects.toThrow();
    });
    await waitFor(() => expect(result.current.stale).toBe(true));

    list.fail = false;
    await vi.advanceTimersByTimeAsync(PHOTO_BOX_POLL_MS);

    await waitFor(() => expect(result.current.stale).toBe(false));
  });

  it('사진함 화면은 이어 받기에 실패한 목록을 주기로 처음부터 다시 받지 않는다', async () => {
    const counts = servePhotos({ total: 250, failNextPages: true });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { result } = renderPhotoBox({ progressive: true });
    await waitFor(() => {
      const { state } = result.current;
      expect(state.kind === 'ready' && state.data.more === 'error').toBe(true);
    });
    const before = { ...counts };

    await vi.advanceTimersByTimeAsync(PHOTO_BOX_POLL_MS);

    // 날짜 모르는 목록의 첫 쪽 확인만
    expect(counts).toEqual({ dated: before.dated, undated: before.undated + 1 });
  });

  it('사진함 화면은 사진을 지우는 중이면 첫 쪽 확인 요청을 보내지 않는다', async () => {
    const counts = servePhotos({ total: 250 });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const client = createTestQueryClient();
    const { result } = renderHook(() => usePhotoBox(undefined, { progressive: true }), {
      wrapper: createQueryWrapper(client),
    });
    await waitFor(() => {
      const { state } = result.current;
      expect(state.kind === 'ready' && state.data.more === undefined).toBe(true);
    });
    // 끝나지 않는 삭제(요청 시간 초과와 무관하게 진행 중으로 둠)
    void client
      .getMutationCache()
      .build(client, {
        mutationKey: photoBoxKeys.deletePhotos(String(MOCK_BUNCH_ID)),
        mutationFn: () => new Promise(() => undefined),
      })
      .execute(undefined);
    const before = { ...counts };

    await vi.advanceTimersByTimeAsync(PHOTO_BOX_POLL_MS);

    expect(counts).toEqual(before);
  });

  it('번들·상세 같은 일반 사용은 마운트할 때만 받고 주기적으로 확인하지 않는다', async () => {
    const counts = servePhotos({ total: 250 });
    await renderUntilAllPages();
    const before = { ...counts };

    await vi.advanceTimersByTimeAsync(PHOTO_BOX_POLL_MS * 2);

    expect(counts).toEqual(before);
  });
});

describe('usePhotoBox 당겨서 새로고침', () => {
  it('프로필·멤버·날짜 있는/없는 사진 목록을 모두 다시 받고, 끝나면 풀린다', async () => {
    const counts = { profile: 0, members: 0, dated: 0, undated: 0 };
    server.use(
      http.get('/api/members/me', () => {
        counts.profile += 1;
        return undefined;
      }),
      http.get('/api/bunches/:bunchId/members', () => {
        counts.members += 1;
        return undefined;
      }),
      http.get('/api/bunches/:bunchId/photos', () => {
        counts.dated += 1;
        return undefined;
      }),
      http.get('/api/bunches/:bunchId/photos/undated', () => {
        counts.undated += 1;
        return undefined;
      }),
    );
    const { result } = renderPhotoBox({ progressive: true });
    await waitFor(() => expect(result.current.state.kind).toBe('ready'));
    await waitFor(() => expect(readyData(result.current.state).more).toBeUndefined());
    const before = { ...counts };

    await act(async () => {
      await result.current.refresh();
    });

    expect(counts.profile).toBeGreaterThan(before.profile);
    expect(counts.members).toBeGreaterThan(before.members);
    // 날짜 있는 목록과 없는 목록
    expect(counts.dated).toBeGreaterThan(before.dated);
    expect(counts.undated).toBeGreaterThan(before.undated);
    expect(result.current.state.kind).toBe('ready');
  });

  it('요청이 하나라도 실패하면 모두 끝난 뒤 거부한다', async () => {
    const { result } = renderPhotoBox({ progressive: true });
    await waitFor(() => expect(result.current.state.kind).toBe('ready'));
    server.use(http.get('/api/bunches/:bunchId/photos', () => fail(500, 'COMMON_001')));

    await act(async () => {
      await expect(result.current.refresh()).rejects.toThrow();
    });
  });
});

describe('usePhotoBox', () => {
  it('처음에는 로딩이고, 끝나면 번치·멤버·전체 사진을 합쳐 준비 상태가 된다', async () => {
    const { result } = renderPhotoBox();
    expect(result.current.state.kind).toBe('loading');

    await waitFor(() => expect(result.current.state.kind).toBe('ready'));
    const data = readyData(result.current.state);
    expect(data.bunch).toMatchObject({ id: '1', name: '여행쥬아' });
    expect(data.members).toHaveLength(5);
    expect(data.photos).toHaveLength(13);
    expect(data.viewer).toEqual({ memberId: String(MOCK_MEMBER_IDS.me), isAdmin: false });
  });

  it('관리자 역할이면 viewer.isAdmin이 true다', async () => {
    mockDb.update((current) => ({
      ...current,
      memberships: current.memberships.map((membership) =>
        membership.memberId === MOCK_MEMBER_IDS.me
          ? { ...membership, role: 'CO_OWNER' }
          : membership,
      ),
    }));
    const { result } = renderPhotoBox();

    await waitFor(() => expect(result.current.state.kind).toBe('ready'));
    expect(readyData(result.current.state).viewer.isAdmin).toBe(true);
  });

  it('날짜를 모르는 사진도 같은 목록에 takenAt null로 들어온다', async () => {
    mockDb.update((current) => ({
      ...current,
      photos: current.photos.map((photo) =>
        photo.photoId === MOCK_PHOTO_IDS.O1
          ? { ...photo, capturedDate: null, capturedTime: null }
          : photo,
      ),
    }));
    const { result } = renderPhotoBox();

    await waitFor(() => expect(result.current.state.kind).toBe('ready'));
    const photos = readyData(result.current.state).photos;
    expect(photos).toHaveLength(13);
    expect(photos.filter((photo) => photo.takenAt === null).map((photo) => photo.id)).toEqual([
      String(MOCK_PHOTO_IDS.O1),
    ]);
  });

  it('기본 번치가 없으면 번치 없음 상태다', async () => {
    mockDb.update((current) => ({ ...current, memberships: [] }));
    const { result } = renderPhotoBox();

    await waitFor(() => expect(result.current.state.kind).toBe('no-bunch'));
  });

  it('요청이 실패하면 오류 상태다', async () => {
    server.use(http.get('/api/bunches/:bunchId/photos', () => fail(500, 'COMMON_500')));
    const { result } = renderPhotoBox();

    await waitFor(() => expect(result.current.state.kind).toBe('error'));
  });

  it('삭제하면 서버 사진이 사라지고 목록을 다시 불러와 반영한다', async () => {
    const { result } = renderPhotoBox();
    await waitFor(() => expect(result.current.state.kind).toBe('ready'));

    let removedCount = 0;
    await act(async () => {
      removedCount = (await result.current.actions.deletePhotos([String(MOCK_PHOTO_IDS.S4)]))
        .removedCount;
    });

    expect(removedCount).toBe(1);
    await waitFor(() => expect(readyData(result.current.state).photos).toHaveLength(12));
  });

  it('날짜를 바꾸면 서버에 반영하고 목록을 다시 받아 그 날짜로 옮겨 보인다', async () => {
    const { result } = renderPhotoBox();
    await waitFor(() => expect(result.current.state.kind).toBe('ready'));
    const mine = String(MOCK_PHOTO_IDS.S4);

    await act(() => result.current.actions.changePhotoDates([mine], new Date(2026, 9, 20)));

    await waitFor(() => {
      const moved = readyData(result.current.state).photos.find((photo) => photo.id === mine);
      expect(moved?.takenAt?.startsWith('2026-10-20')).toBe(true);
    });
  });

  it('멤버 목록 응답이 비어도 준비 상태로 넘어간다', async () => {
    server.use(http.get('/api/bunches/:bunchId/members', () => ok([])));
    const { result } = renderPhotoBox();

    await waitFor(() => expect(result.current.state.kind).toBe('ready'));
    expect(readyData(result.current.state).viewer.isAdmin).toBe(false);
  });

  it('다시 시도하면 실패했던 요청만 다시 보내 준비 상태가 된다', async () => {
    let fail500 = true;
    server.use(
      http.get('/api/bunches/:bunchId/photos', () => {
        if (fail500) return fail(500, 'COMMON_500');
        return ok({ totalCount: 0, photos: [] });
      }),
    );
    const { result } = renderPhotoBox();
    await waitFor(() => expect(result.current.state.kind).toBe('error'));

    fail500 = false;
    act(() => result.current.retry());

    await waitFor(() => expect(result.current.state.kind).toBe('ready'));
  });

  it('날짜 있는 목록과 없는 목록에 같은 사진이 있으면 한 번만 보인다', async () => {
    const row = {
      photoId: 1,
      thumbnailUrl: '/mock/photos/S1-thumb.webp',
      uploaderIds: [1],
      usedInDraftBundle: false,
    };
    server.use(
      http.get('/api/bunches/:bunchId/photos', () =>
        ok({ totalCount: 1, photos: [{ ...row, capturedDate: '2026-10-18' }] }),
      ),
      http.get('/api/bunches/:bunchId/photos/undated', () => ok({ totalCount: 1, photos: [row] })),
    );
    const { result } = renderPhotoBox();

    await waitFor(() => expect(result.current.state.kind).toBe('ready'));
    const photos = readyData(result.current.state).photos;
    expect(photos).toHaveLength(1);
    // 날짜 있는 쪽이 남음
    expect(photos[0]?.takenAt).toBe('2026-10-18T00:00');
  });

  it('목록이 여러 쪽이어도 마지막 쪽까지 모아 전체를 돌려준다', async () => {
    const photo = (photoId: number) => ({
      photoId,
      thumbnailUrl: `/mock/photos/${photoId}-thumb.webp`,
      capturedDate: '2026-10-18',
      uploaderIds: [1],
      usedInDraftBundle: false,
    });
    server.use(
      http.get('/api/bunches/:bunchId/photos', ({ request }) => {
        const cursor = new URL(request.url).searchParams.get('cursor');
        if (cursor === null) return ok({ totalCount: 3, photos: [photo(1)], nextCursor: 'p2' });
        if (cursor === 'p2') return ok({ totalCount: 3, photos: [photo(2)], nextCursor: 'p3' });
        return ok({ totalCount: 3, photos: [photo(3)] });
      }),
    );
    const { result } = renderPhotoBox();

    await waitFor(() => expect(result.current.state.kind).toBe('ready'));
    expect(
      readyData(result.current.state)
        .photos.map((p) => p.id)
        .sort(),
    ).toEqual(['1', '2', '3']);
  });

  it('cursor가 A→B→A로 순환해도 무한 반복하지 않고 받은 사진은 남긴다', async () => {
    let calls = 0;
    const photo = (photoId: number) => ({
      photoId,
      thumbnailUrl: '/mock/photos/S1-thumb.webp',
      capturedDate: '2026-10-18',
      uploaderIds: [1],
      usedInDraftBundle: false,
    });
    server.use(
      http.get('/api/bunches/:bunchId/photos', ({ request }) => {
        calls += 1;
        const cursor = new URL(request.url).searchParams.get('cursor');
        if (cursor === null) return ok({ totalCount: 3, photos: [photo(1)], nextCursor: 'A' });
        if (cursor === 'A') return ok({ totalCount: 3, photos: [photo(2)], nextCursor: 'B' });
        return ok({ totalCount: 3, photos: [photo(3)], nextCursor: 'A' });
      }),
    );
    const { result } = renderPhotoBox();

    await waitFor(() => expect(result.current.state.kind).toBe('ready'));
    expect(calls).toBe(3);
    expect(readyData(result.current.state).photos).toHaveLength(3);
  });

  it('이미 받은 목록이 있으면 삭제 뒤 재조회가 실패해도 오류 화면으로 덮지 않는다', async () => {
    const { result } = renderPhotoBox();
    await waitFor(() => expect(result.current.state.kind).toBe('ready'));

    server.use(http.get('/api/bunches/:bunchId/photos', () => fail(500, 'COMMON_500')));
    await act(async () => {
      await result.current.actions.deletePhotos([String(MOCK_PHOTO_IDS.S4)]);
    });

    expect(result.current.state.kind).toBe('ready');
    // 최신 목록을 받지 못했다는 사실은 화면이 안내하도록 알림
    await waitFor(() => expect(result.current.stale).toBe(true));
  });
});

describe('usePhotoBox 이어서 불러오기', () => {
  const photo = (photoId: number) => ({
    photoId,
    thumbnailUrl: `/mock/photos/${photoId}-thumb.webp`,
    capturedDate: '2026-10-18',
    uploaderIds: [1],
    usedInDraftBundle: false,
  });
  // 둘째 쪽 응답을 테스트가 풀어 줄 때까지 붙잡아 첫 쪽만 온 상태를 관찰함. requested()는 둘째 쪽을 요청했는지
  const holdSecondPage = (secondPage: () => Response | Promise<Response>) => {
    let release: () => void = () => {};
    let secondRequested = false;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.get('/api/bunches/:bunchId/photos', async ({ request }) => {
        const cursor = new URL(request.url).searchParams.get('cursor');
        if (cursor === null) return ok({ totalCount: 2, photos: [photo(1)], nextCursor: 'p2' });
        secondRequested = true;
        await gate;
        return secondPage();
      }),
    );
    return Object.assign(() => release(), { requested: () => secondRequested });
  };

  it('이어서 받는 화면은 첫 쪽이 오면 먼저 보여 주고, 나머지를 다 받으면 more가 없어진다', async () => {
    const release = holdSecondPage(() => ok({ totalCount: 2, photos: [photo(2)] }));
    const { result } = renderPhotoBox({ progressive: true });

    await waitFor(() => expect(result.current.state.kind).toBe('ready'));
    expect(readyData(result.current.state).photos.map((p) => p.id)).toEqual(['1']);
    expect(readyData(result.current.state).more).toBe('loading');

    release();
    await waitFor(() => expect(readyData(result.current.state).photos).toHaveLength(2));
    expect(readyData(result.current.state).more).toBeUndefined();
  });

  it('이어서 받는 화면은 나중 쪽이 실패해도 받은 사진을 유지하고, 다시 시도하면 이어 받는다', async () => {
    let failing = true;
    const release = holdSecondPage(() =>
      failing ? fail(500, 'COMMON_500') : ok({ totalCount: 2, photos: [photo(2)] }),
    );
    const { result } = renderPhotoBox({ progressive: true });
    await waitFor(() => expect(result.current.state.kind).toBe('ready'));

    release();
    await waitFor(() => expect(readyData(result.current.state).more).toBe('error'));
    expect(readyData(result.current.state).photos).toHaveLength(1);
    // 이어 받다 실패한 것은 목록 재조회 실패 안내가 아니라 화면 아래 표시로 알림
    expect(result.current.stale).toBe(false);

    failing = false;
    act(() => result.current.loadMore());
    await waitFor(() => expect(readyData(result.current.state).photos).toHaveLength(2));
    expect(readyData(result.current.state).more).toBeUndefined();
  });

  it('재시도하는 동안은 more가 loading이고, 받는 중에 또 눌러도 요청은 한 번이며, 다시 실패하면 error로 돌아온다', async () => {
    // 둘째 쪽 요청마다 테스트가 풀어 줄 때까지 붙잡고 계속 실패시킴
    const pending: (() => void)[] = [];
    server.use(
      http.get('/api/bunches/:bunchId/photos', async ({ request }) => {
        const cursor = new URL(request.url).searchParams.get('cursor');
        if (cursor === null) return ok({ totalCount: 2, photos: [photo(1)], nextCursor: 'p2' });
        await new Promise<void>((resolve) => pending.push(resolve));
        return fail(500, 'COMMON_500');
      }),
    );
    const { result } = renderPhotoBox({ progressive: true });
    await waitFor(() => expect(pending).toHaveLength(1));

    pending[0]?.();
    await waitFor(() => expect(readyData(result.current.state).more).toBe('error'));

    act(() => result.current.loadMore());
    await waitFor(() => expect(pending).toHaveLength(2));
    // 재시도 중에는 실패 표시가 아니라 로딩
    expect(readyData(result.current.state).more).toBe('loading');
    act(() => result.current.loadMore());
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(pending).toHaveLength(2);

    pending[1]?.();
    await waitFor(() => expect(readyData(result.current.state).more).toBe('error'));
    expect(pending).toHaveLength(2);
  });

  it('이어서 받지 않는 화면(번들)은 마지막 쪽까지 받기 전에는 준비 상태가 되지 않는다', async () => {
    const release = holdSecondPage(() => ok({ totalCount: 2, photos: [photo(2)] }));
    const { result } = renderPhotoBox();

    // 첫 쪽을 받고 둘째 쪽을 요청한 뒤에도 둘째 쪽이 올 때까지 로딩
    await waitFor(() => expect(release.requested()).toBe(true));
    // 첫 쪽 결과가 상태에 반영될 틱을 몇 번 흘림(시간이 아니라 틱 수)
    await act(async () => {
      for (let tick = 0; tick < 3; tick += 1)
        await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(result.current.state.kind).toBe('loading');

    release();
    await waitFor(() => expect(result.current.state.kind).toBe('ready'));
    expect(readyData(result.current.state).photos).toHaveLength(2);
    expect(readyData(result.current.state).more).toBeUndefined();
  });

  it('이어서 받지 않는 화면은 나중 쪽이 실패하면 오류 상태가 된다', async () => {
    const release = holdSecondPage(() => fail(500, 'COMMON_500'));
    const { result } = renderPhotoBox();

    release();
    await waitFor(() => expect(result.current.state.kind).toBe('error'));
  });
});
