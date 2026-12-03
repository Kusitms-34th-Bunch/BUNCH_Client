import type { ReactNode } from 'react';
import { toast } from '@app/design-system';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TEMPORARY_ERROR } from '@/lib/messages';
import { createQueryClient } from '@/providers/queryClient';
import { fail, installFetchServer, type FetchServer } from '@/test/fetchServer';
import { spotsKeys } from './keys';
import { useStopSpotMutation } from './queries';

vi.mock('@app/design-system', () => ({ toast: vi.fn() }));

const setup = () => {
  const queryClient = createQueryClient();
  queryClient.setQueryData(spotsKeys.lists(), { cached: true });
  queryClient.setQueryData(spotsKeys.detail('12'), { cached: true });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { queryClient, wrapper };
};

const isInvalidated = (queryClient: QueryClient, key: readonly unknown[]) =>
  queryClient.getQueryState(key)?.isInvalidated ?? false;

let server: FetchServer;
beforeEach(() => {
  vi.mocked(toast).mockClear();
  server = installFetchServer();
});
afterEach(() => {
  vi.unstubAllGlobals();
  expect(server.unhandled).toEqual([]);
});

describe('useStopSpotMutation', () => {
  it('중지하면 목록과 상세를 다시 받게 표시한다', async () => {
    server.on('POST', 'v1/admin/spots/:id/stop', () => null);
    const { queryClient, wrapper } = setup();
    const { result } = renderHook(() => useStopSpotMutation(), { wrapper });

    // #S-0012: 노출 중인 플로디스튜디오
    await act(() => result.current.mutateAsync('12'));

    expect(server.callsTo('POST', 'v1/admin/spots/12/stop')).toHaveLength(1);
    expect(isInvalidated(queryClient, spotsKeys.lists())).toBe(true);
    expect(isInvalidated(queryClient, spotsKeys.detail('12'))).toBe(true);
    expect(toast).not.toHaveBeenCalled();
  });

  it('이미 종료된 스팟은 거절하고 공통 오류를 안내하며 그래도 다시 받게 표시한다', async () => {
    // 이미 종료·임시 저장이면 서버가 409 ADMIN_003
    server.on('POST', 'v1/admin/spots/:id/stop', () => fail(409, 'ADMIN_003'));
    const { queryClient, wrapper } = setup();
    const { result } = renderHook(() => useStopSpotMutation(), { wrapper });

    await act(() => result.current.mutateAsync('12').catch(() => undefined));

    expect(toast).toHaveBeenCalledWith(TEMPORARY_ERROR);
    expect(isInvalidated(queryClient, spotsKeys.lists())).toBe(true);
  });
});
