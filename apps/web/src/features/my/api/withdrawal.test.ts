import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fail, ok } from '@/mocks/lib/envelope';
import { server } from '@/mocks/server';
import { withdraw } from './withdrawal';

const order = vi.hoisted((): string[] => []);
const releasePickedPhotos = vi.hoisted(() => vi.fn());
vi.mock('@/shared/bridge/client', () => ({
  isNativeShell: () => true,
  photoUploadBridge: {
    isNativeMethodAvailable: () => true,
    releasePickedPhotos,
  },
}));

beforeEach(() => {
  order.length = 0;
  releasePickedPhotos.mockReset();
  releasePickedPhotos.mockImplementation(() => {
    order.push('release');
    return Promise.resolve();
  });
  server.use(
    http.post('/api/auth/logout', () => {
      order.push('logout');
      return HttpResponse.json({});
    }),
  );
});

describe('withdraw 쉘 사진 놓기(#660)', () => {
  it('서버 탈퇴가 성공하면 쿠키를 지우기 전에 쉘이 고른 사진을 놓게 한다', async () => {
    server.use(
      http.post('/api/members/me/withdrawal', () => {
        order.push('withdrawal');
        return ok(null);
      }),
    );

    await withdraw();

    expect(order).toEqual(['withdrawal', 'release', 'logout']);
  });

  it('탈퇴가 실패하면 계정이 그대로라 사진을 놓지 않는다', async () => {
    server.use(http.post('/api/members/me/withdrawal', () => fail(409, 'MOCK_WITHDRAWAL_OWNER')));

    await expect(withdraw()).rejects.toBeInstanceOf(Error);

    expect(releasePickedPhotos).not.toHaveBeenCalled();
    expect(order).toEqual([]);
  });
});
