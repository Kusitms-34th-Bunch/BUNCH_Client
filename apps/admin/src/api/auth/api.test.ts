import { ApiError, isApiError } from '@app/api-core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSession, getMe } from './api';

const requestJsonMock = vi.hoisted(() => vi.fn());
vi.mock('../http', () => ({ requestJson: requestJsonMock }));

const apiError = (status: number) =>
  new ApiError({ message: `status ${status}`, category: 'server', status });

afterEach(() => {
  requestJsonMock.mockReset();
});

describe('createSession', () => {
  it('성공하면 관리자 정보를 돌려준다', async () => {
    const profile = { username: 'admin', profileImageUrl: null };
    requestJsonMock.mockResolvedValueOnce(profile);
    await expect(createSession({ username: 'admin', password: 'pw' })).resolves.toEqual({
      status: 'success',
      profile,
    });
  });

  it.each([400, 401])('%i이면 입력란 오류(invalid)로 돌려준다', async (status) => {
    requestJsonMock.mockRejectedValueOnce(apiError(status));
    await expect(createSession({ username: 'admin', password: 'pw' })).resolves.toEqual({
      status: 'invalid',
    });
  });

  it.each([429, 500])('%i이면 던져 공통 안내로 넘긴다', async (status) => {
    requestJsonMock.mockRejectedValueOnce(apiError(status));
    await expect(createSession({ username: 'admin', password: 'pw' })).rejects.toMatchObject({
      status,
    });
  });
});

describe('getMe', () => {
  it('필요한 필드만 골라 돌려준다', async () => {
    requestJsonMock.mockResolvedValueOnce({ username: 'admin', profileImageUrl: 42, extra: 1 });
    await expect(getMe()).resolves.toEqual({ username: 'admin', profileImageUrl: null });
  });

  it('계정명이 없는 응답은 서버 오류로 던진다', async () => {
    requestJsonMock.mockResolvedValueOnce(null);
    const error: unknown = await getMe().catch((caught: unknown) => caught);
    expect(isApiError(error) && error.category).toBe('server');
  });
});
