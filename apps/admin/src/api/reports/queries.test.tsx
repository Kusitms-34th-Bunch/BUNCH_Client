import type { ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '@/providers/queryClient';
import { installFetchServer, type FetchServer } from '@/test/fetchServer';
import {
  bundleReportDetail,
  reportEntry,
  reportList,
  reportSummary,
} from '@/test/fixtures/reports';
import { reportsKeys } from './keys';
import { useReportDetail, useReportSearchCheck } from './queries';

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

let server: FetchServer;

/** 상세 조회 흉내. 서버가 조회 때 접수를 검토 중으로 바꾼 응답 */
const serveDetail = (wait?: Promise<void>) => {
  server.on('GET', 'v1/admin/reports/:id', async () => {
    await wait;
    return bundleReportDetail(1030);
  });
  server.on('GET', 'v1/admin/reports/:id/history', () => ({ reports: [reportEntry(1030)] }));
  server.on('GET', 'v1/admin/reports/:id/suspension-preview', () => ({ bulkCount: 0 }));
};

beforeEach(() => {
  server = installFetchServer();
});
afterEach(() => {
  expect(server.unhandled).toEqual([]);
  vi.unstubAllGlobals();
});

describe('useReportDetail', () => {
  it('Drawer가 닫혀 있으면 상세를 받지 않는다(서버의 검토 중 전환을 일으키지 않음)', async () => {
    const { wrapper } = setup();
    const { result } = renderHook(() => useReportDetail('1030', false), { wrapper });

    await act(() => new Promise((resolve) => setTimeout(resolve, 100)));

    expect(result.current.fetchStatus).toBe('idle');
    expect(result.current.data).toBeUndefined();
    expect(server.calls).toEqual([]);
  });

  it('응답 전에 Drawer를 닫아도 늦게 온 응답에서 목록을 다시 받는다', async () => {
    let respond = () => {};
    serveDetail(
      new Promise<void>((resolve) => {
        respond = resolve;
      }),
    );
    const { wrapper, listsInvalidated } = setup();
    const { result, rerender } = renderHook(({ open }) => useReportDetail('1030', open), {
      wrapper,
      initialProps: { open: true },
    });
    await waitFor(() => expect(server.callsTo('GET', 'v1/admin/reports/:id')).toHaveLength(1));
    rerender({ open: false });
    expect(listsInvalidated()).toBe(false);
    respond();

    await waitFor(() => expect(result.current.data?.status).toBe('reviewing'));
    await waitFor(() => expect(listsInvalidated()).toBe(true));
  });

  it('열고 처음 받은 결과에서만 목록을 다시 받고, 처리 뒤 상세를 다시 받을 때는 또 받지 않는다', async () => {
    serveDetail();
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
    expect(server.callsTo('GET', 'v1/admin/reports/:id')).toHaveLength(2);
  });
});

describe('useReportSearchCheck', () => {
  const PARAMS = {
    tab: 'received',
    target: 'all',
    reason: 'all',
    result: 'all',
    q: '',
    sort: 'latest',
    page: 1,
    size: 8,
  } as const;

  it('지금 탭에 없어도 다른 탭에 결과가 있으면 있다고 본다(모든 탭 기준)', async () => {
    // 「성수러버」 신고는 「조치」 탭에만 있음
    server.on('GET', 'v1/admin/reports', ({ searchParams }) =>
      searchParams.query === '성수러버' && searchParams.status === 'ACTIONED'
        ? reportList([reportSummary(1038, { status: 'ACTIONED', bunchName: '성수러버' })], {
            size: 1,
          })
        : reportList([]),
    );
    const { wrapper } = setup();
    const { result } = renderHook(() => useReportSearchCheck(), { wrapper });
    await expect(result.current({ ...PARAMS, q: '성수러버' })).resolves.toBe(true);
    await expect(result.current({ ...PARAMS, q: '없는번치이름' })).resolves.toBe(false);

    // 지금 탭은 화면 조건 그대로, 나머지 탭은 첫 쪽 1건만
    const queries = server.callsTo('GET', 'v1/admin/reports').map((call) => call.searchParams);
    // 탭 4개를 동시에 물어 순서는 보장하지 않음
    const first = queries.slice(0, 4);
    expect(first).toHaveLength(4);
    expect(first).toEqual(
      expect.arrayContaining([
        { status: 'RECEIVED', sort: 'LATEST', page: '1', size: '8', query: '성수러버' },
        { status: 'REVIEWING', sort: 'LATEST', page: '1', size: '1', query: '성수러버' },
        { status: 'ACTIONED', sort: 'LATEST', page: '1', size: '1', query: '성수러버' },
        { status: 'DISMISSED', sort: 'LATEST', page: '1', size: '1', query: '성수러버' },
      ]),
    );
  });
});
