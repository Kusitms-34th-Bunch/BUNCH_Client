import type { ReactNode } from 'react';
import { toast } from '@app/design-system';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AUTO_CLOSED_TEXT, TEMPORARY_ERROR } from '@/lib/messages';
import { createQueryClient } from '@/providers/queryClient';
import { fail, installFetchServer, type FetchServer } from '@/test/fetchServer';
import { commentReportDetail } from '@/test/fixtures/reports';
import { reportsKeys } from './reports/keys';
import { useProcessReportMutation } from './reports/queries';
import { suspensionKeys } from './suspensions/keys';
import { useUnsuspendBunchMutation, useUnsuspendMemberMutation } from './suspensions/queries';

vi.mock('@app/design-system', () => ({ toast: vi.fn() }));

// 화면 사이 갱신: 한 리소스를 바꾼 mutation이 다른 리소스 캐시도 낡은 것으로 표시하는지, 실패 안내는 공통 처리가 띄우는지
const setup = () => {
  const queryClient = createQueryClient();
  // 화면이 열려 있지 않은 캐시라 invalidate는 다시 받지 않고 낡음 표시만 함
  for (const key of [
    suspensionKeys.memberDetail('u_10293'),
    suspensionKeys.countsAll(),
    reportsKeys.lists(),
    reportsKeys.detail('1030'),
  ]) {
    queryClient.setQueryData(key, { cached: true });
  }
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
  // 처리·숨김 해제·정지 해제 응답은 data 없는 성공 envelope
  server.on('POST', 'v1/admin/reports/:id/actions', () => null);
  server.on('POST', 'v1/admin/members/:id/suspension/release', () => null);
  server.on('POST', 'v1/admin/bunches/:id/suspension/release', () => null);
});
afterEach(() => {
  expect(server.unhandled).toEqual([]);
  vi.unstubAllGlobals();
});

describe('신고 처리 mutation', () => {
  it('처리하면 회원・번치 관리 캐시도 다시 받게 표시한다', async () => {
    const { queryClient, wrapper } = setup();
    const { result } = renderHook(() => useProcessReportMutation(), { wrapper });

    await act(() =>
      result.current.mutateAsync({ id: '1030', input: { action: 'dismiss', memo: '' } }),
    );

    expect(server.callsTo('POST', 'v1/admin/reports/1030/actions')).toHaveLength(1);
    expect(isInvalidated(queryClient, suspensionKeys.memberDetail('u_10293'))).toBe(true);
    expect(isInvalidated(queryClient, suspensionKeys.countsAll())).toBe(true);
    expect(toast).not.toHaveBeenCalled();
  });

  it('보는 사이 자동 조치됐으면 그 사유를 안내하고 실패해도 목록을 다시 받게 표시한다', async () => {
    // 처리 요청은 409, 다시 받은 상세엔 작성자 삭제 자동 조치가 있음
    server.on('POST', 'v1/admin/reports/:id/actions', () => fail(409, 'ADMIN_002'));
    server.on('GET', 'v1/admin/reports/:id', () =>
      commentReportDetail(1040, {
        status: 'ACTIONED',
        deleted: true,
        actions: [{ action: 'AUTHOR_DELETED', createdAt: '2026-11-01T06:00:00Z' }],
      }),
    );
    const { queryClient, wrapper } = setup();
    const { result } = renderHook(() => useProcessReportMutation(), { wrapper });

    await act(() =>
      result.current
        .mutateAsync({ id: '1040', input: { action: 'hide', memo: '' } })
        .catch(() => undefined),
    );

    expect(toast).toHaveBeenCalledWith(AUTO_CLOSED_TEXT.author_deleted);
    expect(isInvalidated(queryClient, reportsKeys.lists())).toBe(true);
  });
});

describe('정지 해제 mutation', () => {
  it('회원 정지를 해제하면 신고 상세 캐시도 다시 받게 표시한다', async () => {
    const { queryClient, wrapper } = setup();
    const { result } = renderHook(() => useUnsuspendMemberMutation(), { wrapper });

    await act(() => result.current.mutateAsync('u_10293'));

    expect(server.callsTo('POST', 'v1/admin/members/u_10293/suspension/release')).toHaveLength(1);
    expect(isInvalidated(queryClient, reportsKeys.detail('1030'))).toBe(true);
  });

  it('번치 정지를 해제해도 신고 상세 캐시를 다시 받게 표시한다', async () => {
    const { queryClient, wrapper } = setup();
    const { result } = renderHook(() => useUnsuspendBunchMutation(), { wrapper });

    await act(() => result.current.mutateAsync('b_2041'));

    expect(server.callsTo('POST', 'v1/admin/bunches/b_2041/suspension/release')).toHaveLength(1);
    expect(isInvalidated(queryClient, reportsKeys.detail('1030'))).toBe(true);
  });

  it('해제에 실패하면 공통 오류를 안내하고 그래도 다시 받게 표시한다', async () => {
    server.on('POST', 'v1/admin/members/:id/suspension/release', () => fail(500, 'COMMON_001'));
    const { queryClient, wrapper } = setup();
    const { result } = renderHook(() => useUnsuspendMemberMutation(), { wrapper });

    await act(() => result.current.mutateAsync('u_10293').catch(() => undefined));

    expect(toast).toHaveBeenCalledWith(TEMPORARY_ERROR);
    expect(isInvalidated(queryClient, suspensionKeys.memberDetail('u_10293'))).toBe(true);
  });
});
