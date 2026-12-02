import { InfiniteQueryObserver } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { MOCK_BUNCH_ID, MOCK_SECOND_BUNCH_ID } from '@/mocks/db/seed';
// 가짜 서버가 세션의 지금 번치를 돌려주는 동작에 기댐
import '@/mocks/server';
import { DiscardedResponseError } from '@/shared/lib/reportApiError';
import { sharedKeys } from '@/shared/query/keys';
import { createTestQueryClient } from '@/shared/query/testing';
import { ALL_MEMBERS } from '../lib/types';
import { pinnedPlacesQueryOptions } from './pinnedPlaces';

describe('pinnedPlacesQueryOptions', () => {
  it('지금 번치의 첫 쪽은 그대로 받는다', async () => {
    const client = createTestQueryClient();

    const data = await client.fetchInfiniteQuery(
      pinnedPlacesQueryOptions(String(MOCK_BUNCH_ID), ALL_MEMBERS),
    );

    expect(data.pages[0]?.bunchId).toBe(String(MOCK_BUNCH_ID));
  });

  it('미리 받아 둔 목록도 화면에 들어오면 다시 받는다(다른 탭에서 콕한 장소 반영)', async () => {
    const client = createTestQueryClient();
    const options = pinnedPlacesQueryOptions(String(MOCK_BUNCH_ID), ALL_MEMBERS);
    await client.prefetchInfiniteQuery({ ...options, staleTime: 30_000 });
    // 번치 홈에서 미리 받은 뒤 잠시 지나 들어옴(방금 받은 값은 다시 받지 않는 1초를 넘김)
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 2000);

    const unsubscribe = new InfiniteQueryObserver(client, options).subscribe(() => {});
    try {
      await vi.waitFor(() =>
        expect(client.getQueryState(options.queryKey)?.dataUpdateCount).toBe(2),
      );
    } finally {
      unsubscribe();
      vi.restoreAllMocks();
    }
  });

  it('첫 쪽이 다른 번치 응답이면 그 목록 key에 넣지 않고 내 정보를 다시 받게 한다', async () => {
    const client = createTestQueryClient();
    client.setQueryData(sharedKeys.me(), { stale: false });
    const options = pinnedPlacesQueryOptions(String(MOCK_SECOND_BUNCH_ID), ALL_MEMBERS);

    // 일부러 버린 응답이라 오류 보고에서 빠지는 종류로 던짐
    await expect(client.fetchInfiniteQuery(options)).rejects.toBeInstanceOf(DiscardedResponseError);
    expect(client.getQueryData(options.queryKey)).toBeUndefined();
    expect(client.getQueryState(sharedKeys.me())?.isInvalidated).toBe(true);
  });
});
