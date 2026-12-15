import type { ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createQueryClient } from '@/providers/queryClient';
import { fail, installFetchServer, type FetchServer } from '@/test/fetchServer';
import { authKeys } from './keys';
import { useLoginMutation, useLogoutMutation } from './queries';

vi.mock('@app/design-system', () => ({ toast: vi.fn() }));

const LOGIN = 'v1/admin/auth/login';
const LOGOUT = 'v1/admin/auth/logout';
const PROFILE = { username: 'admin', profileImageUrl: null };

let server: FetchServer;
beforeEach(() => {
  server = installFetchServer();
});
afterEach(() => {
  expect(server.unhandled).toEqual([]);
  vi.unstubAllGlobals();
});

const setup = <T,>(hook: () => T) => {
  const onUnauthorized = vi.fn();
  const client = createQueryClient(undefined, { onUnauthorized });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, onUnauthorized, ...renderHook(hook, { wrapper }) };
};

it('로그인하면 입력값을 보내고 관리자 정보를 캐시에 넣는다', async () => {
  server.on('POST', LOGIN, () => PROFILE);
  const { client, result } = setup(useLoginMutation);
  const input = { username: 'admin', password: 'pw' };
  await act(() => result.current.mutateAsync(input));
  expect(server.callsTo('POST', LOGIN)[0]?.body).toEqual(input);
  expect(client.getQueryData(authKeys.me())).toEqual(PROFILE);
});

it('로그아웃에 성공하면 캐시를 비운다', async () => {
  server.on('POST', LOGOUT, () => null);
  const { client, result } = setup(useLogoutMutation);
  client.setQueryData(authKeys.me(), PROFILE);
  await act(() => result.current.mutateAsync());
  expect(client.getQueryData(authKeys.me())).toBeUndefined();
});

it('로그아웃이 서버 오류로 실패하면 쿠키가 남으므로 캐시를 유지한다', async () => {
  server.on('POST', LOGOUT, () => fail(500, 'SERVER_ERROR'));
  const { client, onUnauthorized, result } = setup(useLogoutMutation);
  client.setQueryData(authKeys.me(), PROFILE);
  await act(() => result.current.mutateAsync().catch(() => undefined));
  expect(client.getQueryData(authKeys.me())).toEqual(PROFILE);
  expect(onUnauthorized).not.toHaveBeenCalled();
});

it('이미 만료된 로그아웃(401)은 공통 처리로 넘긴다', async () => {
  server.on('POST', LOGOUT, () => fail(401, 'AUTH_001'));
  const { onUnauthorized, result } = setup(useLogoutMutation);
  await act(() => result.current.mutateAsync().catch(() => undefined));
  expect(onUnauthorized).toHaveBeenCalledOnce();
});
