import type { ReactNode } from 'react';
import { toast } from '@app/design-system';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AUTO_CLOSED_TEXT, TEMPORARY_ERROR } from '@/lib/messages';
import { createQueryClient } from '@/providers/queryClient';
import { resetFakeReports } from '@/test/fakes/reports';
import { resetFakeBunches, resetFakeMembers } from '@/test/fakes/suspensions';
import { reportsKeys } from './reports/keys';
import { useProcessReportMutation } from './reports/queries';
import { suspensionKeys } from './suspensions/keys';
import { useUnsuspendBunchMutation, useUnsuspendMemberMutation } from './suspensions/queries';

// 실제 API 대신 테스트용 가짜 신고 서버(같은 함수 모양)
vi.mock('@/api/reports/api', () => import('@/test/fakes/reports'));
// 실제 API 대신 테스트용 가짜 정지 대상 서버(같은 함수 모양)
vi.mock('@/api/suspensions/api', () => import('@/test/fakes/suspensions'));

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

beforeEach(() => {
  vi.mocked(toast).mockClear();
  resetFakeReports();
  resetFakeMembers();
  resetFakeBunches();
});

describe('신고 처리 mutation', () => {
  it('처리하면 회원・번치 관리 캐시도 다시 받게 표시한다', async () => {
    const { queryClient, wrapper } = setup();
    const { result } = renderHook(() => useProcessReportMutation(), { wrapper });

    await act(() =>
      result.current.mutateAsync({ id: '1030', input: { action: 'dismiss', memo: '' } }),
    );

    expect(isInvalidated(queryClient, suspensionKeys.memberDetail('u_10293'))).toBe(true);
    expect(isInvalidated(queryClient, suspensionKeys.countsAll())).toBe(true);
    expect(toast).not.toHaveBeenCalled();
  });

  it('보는 사이 자동 조치됐으면 그 사유를 안내하고 실패해도 목록을 다시 받게 표시한다', async () => {
    const { queryClient, wrapper } = setup();
    const { result } = renderHook(() => useProcessReportMutation(), { wrapper });

    // #R-1040: 처리 요청 때 작성자가 지운 것으로 바뀌는 가짜 신고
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

    expect(isInvalidated(queryClient, reportsKeys.detail('1030'))).toBe(true);
  });

  it('번치 정지를 해제해도 신고 상세 캐시를 다시 받게 표시한다', async () => {
    const { queryClient, wrapper } = setup();
    const { result } = renderHook(() => useUnsuspendBunchMutation(), { wrapper });

    await act(() => result.current.mutateAsync('b_2041'));

    expect(isInvalidated(queryClient, reportsKeys.detail('1030'))).toBe(true);
  });

  it('해제에 실패하면 공통 오류를 안내하고 그래도 다시 받게 표시한다', async () => {
    const { queryClient, wrapper } = setup();
    const { result } = renderHook(() => useUnsuspendMemberMutation(), { wrapper });

    await act(() => result.current.mutateAsync('없는-회원').catch(() => undefined));

    expect(toast).toHaveBeenCalledWith(TEMPORARY_ERROR);
    expect(isInvalidated(queryClient, suspensionKeys.memberDetail('u_10293'))).toBe(true);
  });
});
