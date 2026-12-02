import type { ZodType } from 'zod';
import { ApiError, INVALID_RESPONSE_CODE, isApiError, parseOrThrow } from '@app/api-core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSession, getMe } from './api';

// 요청만 흉내 내고 스키마 검사는 실제로 거침(응답 계약 검사까지 확인)
const responseMock = vi.hoisted(() => vi.fn<() => Promise<unknown>>());
vi.mock('../http', () => ({
  requestData: async (_path: string, schema: ZodType, context: string) =>
    parseOrThrow(schema, await responseMock(), context),
}));

const apiError = (status: number) =>
  new ApiError({ message: `status ${status}`, category: 'server', status });

afterEach(() => {
  responseMock.mockReset();
});

describe('createSession', () => {
  it('성공하면 관리자 정보를 돌려준다(프로필 이미지가 없으면 null)', async () => {
    responseMock.mockResolvedValueOnce({ username: 'admin' });
    await expect(createSession({ username: 'admin', password: 'pw' })).resolves.toEqual({
      status: 'success',
      profile: { username: 'admin', profileImageUrl: null },
    });
  });

  it.each([400, 401])('%i이면 입력란 오류(invalid)로 돌려준다', async (status) => {
    responseMock.mockRejectedValueOnce(apiError(status));
    await expect(createSession({ username: 'admin', password: 'pw' })).resolves.toEqual({
      status: 'invalid',
    });
  });

  it.each([429, 500])('%i이면 던져 공통 안내로 넘긴다', async (status) => {
    responseMock.mockRejectedValueOnce(apiError(status));
    await expect(createSession({ username: 'admin', password: 'pw' })).rejects.toMatchObject({
      status,
    });
  });
});

describe('getMe', () => {
  it('계약에 있는 필드만 골라 돌려준다', async () => {
    responseMock.mockResolvedValueOnce({ username: 'admin', profileImageUrl: null, extra: 1 });
    await expect(getMe()).resolves.toEqual({ username: 'admin', profileImageUrl: null });
  });

  it('계정명이 없는 응답은 계약 위반(INVALID_RESPONSE)으로 던진다', async () => {
    responseMock.mockResolvedValueOnce(null);
    const error: unknown = await getMe().catch((caught: unknown) => caught);
    expect(isApiError(error) && error.code).toBe(INVALID_RESPONSE_CODE);
  });
});
