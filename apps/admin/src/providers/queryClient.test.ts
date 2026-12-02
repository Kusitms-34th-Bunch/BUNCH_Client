import { ApiError } from '@app/api-core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createQueryClient } from './queryClient';

const toastMock = vi.hoisted(() => vi.fn());
vi.mock('@app/design-system', () => ({ toast: toastMock }));

const unauthorized = () => new ApiError({ message: '인증 필요', category: 'auth', status: 401 });
const serverError = () => new ApiError({ message: '서버 오류', category: 'server', status: 500 });

const setup = () => {
  const onUnauthorized = vi.fn();
  const client = createQueryClient({ queries: { retry: false } }, { onUnauthorized });
  return { client, onUnauthorized };
};

afterEach(() => {
  toastMock.mockReset();
});

describe('createQueryClient 401 처리', () => {
  it('일반 요청이 401이면 onUnauthorized를 부른다', async () => {
    const { client, onUnauthorized } = setup();
    await client
      .fetchQuery({ queryKey: ['reports'], queryFn: () => Promise.reject(unauthorized()) })
      .catch(() => undefined);
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });

  it('401이 아닌 실패는 onUnauthorized를 부르지 않는다', async () => {
    const { client, onUnauthorized } = setup();
    await client
      .fetchQuery({ queryKey: ['reports'], queryFn: () => Promise.reject(serverError()) })
      .catch(() => undefined);
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('캐시가 빈 로그인 확인(authCheck)의 401은 route에 맡긴다', async () => {
    const { client, onUnauthorized } = setup();
    await client
      .fetchQuery({
        queryKey: ['me'],
        queryFn: () => Promise.reject(unauthorized()),
        meta: { authCheck: true },
      })
      .catch(() => undefined);
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('로그인한 뒤 다시 받은 로그인 확인의 401(만료)은 공통 처리', async () => {
    const { client, onUnauthorized } = setup();
    client.setQueryData(['me'], { username: 'admin', profileImageUrl: null });
    await client
      .fetchQuery({
        queryKey: ['me'],
        queryFn: () => Promise.reject(unauthorized()),
        meta: { authCheck: true },
        staleTime: 0,
      })
      .catch(() => undefined);
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });

  it('mutation이 401이면 실패 토스트 없이 onUnauthorized만', async () => {
    const { client, onUnauthorized } = setup();
    await client
      .getMutationCache()
      .build(client, {
        mutationFn: () => Promise.reject(unauthorized()),
        meta: { errorMessage: '잠시 후 다시 시도해주세요.' },
      })
      .execute(undefined)
      .catch(() => undefined);
    expect(onUnauthorized).toHaveBeenCalledOnce();
    expect(toastMock).not.toHaveBeenCalled();
  });

  it('mutation이 다른 이유로 실패하면 meta.errorMessage 토스트', async () => {
    const { client, onUnauthorized } = setup();
    await client
      .getMutationCache()
      .build(client, {
        mutationFn: () => Promise.reject(serverError()),
        meta: { errorMessage: '잠시 후 다시 시도해주세요.' },
      })
      .execute(undefined)
      .catch(() => undefined);
    expect(onUnauthorized).not.toHaveBeenCalled();
    expect(toastMock).toHaveBeenCalledWith('잠시 후 다시 시도해주세요.');
  });
});
