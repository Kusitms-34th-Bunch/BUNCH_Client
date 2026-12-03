import type { ReactNode } from 'react';
import { toast } from '@app/design-system';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TEMPORARY_ERROR } from '@/lib/messages';
import { createQueryClient } from '@/providers/queryClient';
import { resetFakeSpots } from '@/test/fakes/spots';
import { spotsKeys } from './keys';
import { useStopSpotMutation } from './queries';

vi.mock('@app/design-system', () => ({ toast: vi.fn() }));
vi.mock('./api', () => import('@/test/fakes/spots'));

const setup = () => {
  const queryClient = createQueryClient();
  queryClient.setQueryData(spotsKeys.lists(), { cached: true });
  queryClient.setQueryData(spotsKeys.detail('0012'), { cached: true });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { queryClient, wrapper };
};

const isInvalidated = (queryClient: QueryClient, key: readonly unknown[]) =>
  queryClient.getQueryState(key)?.isInvalidated ?? false;

beforeEach(() => {
  vi.mocked(toast).mockClear();
  resetFakeSpots();
});

describe('useStopSpotMutation', () => {
  it('중지하면 목록과 상세를 다시 받게 표시한다', async () => {
    const { queryClient, wrapper } = setup();
    const { result } = renderHook(() => useStopSpotMutation(), { wrapper });

    // #S-0012: 노출 중인 플로디스튜디오
    await act(() => result.current.mutateAsync('0012'));

    expect(isInvalidated(queryClient, spotsKeys.lists())).toBe(true);
    expect(isInvalidated(queryClient, spotsKeys.detail('0012'))).toBe(true);
    expect(toast).not.toHaveBeenCalled();
  });

  it('이미 종료된 스팟은 거절하고 공통 오류를 안내하며 그래도 다시 받게 표시한다', async () => {
    const { queryClient, wrapper } = setup();
    const { result } = renderHook(() => useStopSpotMutation(), { wrapper });

    await act(() => result.current.mutateAsync('0012'));
    queryClient.setQueryData(spotsKeys.lists(), { cached: true });
    await act(() => result.current.mutateAsync('0012').catch(() => undefined));

    expect(toast).toHaveBeenCalledWith(TEMPORARY_ERROR);
    expect(isInvalidated(queryClient, spotsKeys.lists())).toBe(true);
  });
});
