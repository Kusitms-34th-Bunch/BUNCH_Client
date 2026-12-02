import type { ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { FAKE_DELAY_MS } from '@/api/fake';
import { resetFakeReports } from '@/api/reports/fakeReports';
import { createQueryClient } from '@/providers/queryClient';
import { reportsKeys } from './keys';
import { useReportDetail } from './queries';

const setup = () => {
  const queryClient = createQueryClient({ queries: { retry: false } });
  queryClient.setQueryData(reportsKeys.lists(), { cached: true });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  const listsInvalidated = () =>
    queryClient.getQueryState(reportsKeys.lists())?.isInvalidated ?? false;
  return { queryClient, wrapper, listsInvalidated };
};

beforeEach(() => {
  resetFakeReports();
});

describe('useReportDetail', () => {
  it('Drawer가 닫혀 있으면 상세를 받지 않는다(서버의 검토 중 전환을 일으키지 않음)', async () => {
    const { wrapper } = setup();
    const { result } = renderHook(() => useReportDetail('1030', false), { wrapper });

    await act(() => new Promise((resolve) => setTimeout(resolve, FAKE_DELAY_MS + 100)));

    expect(result.current.fetchStatus).toBe('idle');
    expect(result.current.data).toBeUndefined();
  });

  it('응답 전에 Drawer를 닫아도 늦게 온 응답에서 목록을 다시 받는다', async () => {
    const { wrapper, listsInvalidated } = setup();
    const { result, rerender } = renderHook(({ open }) => useReportDetail('1030', open), {
      wrapper,
      initialProps: { open: true },
    });
    rerender({ open: false });

    await waitFor(() => expect(result.current.data?.status).toBe('reviewing'));
    await waitFor(() => expect(listsInvalidated()).toBe(true));
  });

  it('열고 처음 받은 결과에서만 목록을 다시 받고, 처리 뒤 상세를 다시 받을 때는 또 받지 않는다', async () => {
    const { queryClient, wrapper, listsInvalidated } = setup();
    const { result } = renderHook(() => useReportDetail('1030', true), { wrapper });

    await waitFor(() => expect(result.current.data?.status).toBe('reviewing'));
    await waitFor(() => expect(listsInvalidated()).toBe(true));

    // 낡음 표시를 지운 뒤 처리 mutation처럼 상세만 다시 받게 함
    queryClient.setQueryData(reportsKeys.lists(), { cached: true });
    const before = result.current.dataUpdatedAt;
    await act(() => queryClient.invalidateQueries({ queryKey: reportsKeys.details() }));
    await waitFor(() => expect(result.current.dataUpdatedAt).toBeGreaterThan(before));

    expect(listsInvalidated()).toBe(false);
  });
});
