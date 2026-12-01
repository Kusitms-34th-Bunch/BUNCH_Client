import { http } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ok } from '@/mocks/lib/envelope';
import { server } from '@/mocks/server';
import { createTestQueryClient } from '@/shared/query/testing';
import { EARLY_SESSION_KEY, takeEarlySession } from '../lib/earlySession';
import { sessionQueryOptions } from './session';

const ONBOARDING = {
  memberId: 3,
  signupStatus: 'COMPLETED',
  termsAccepted: true,
  defaultBunchId: 7,
};
const GLOBAL_KEY = EARLY_SESSION_KEY;

// 인라인 스크립트가 해 두는 것처럼 먼저 받은 결과를 전역에 둠
const placeEarly = (result: unknown) => Reflect.set(window, GLOBAL_KEY, Promise.resolve(result));

// 클라이언트가 세션 확인을 몇 번 요청했는지
const countRequests = () => {
  const counter = { count: 0 };
  server.use(
    http.get('/api/members/me/onboarding', () => {
      counter.count += 1;
      return ok(ONBOARDING);
    }),
  );
  return counter;
};

afterEach(() => {
  Reflect.deleteProperty(window, GLOBAL_KEY);
});

describe('첫 진입 세션 확인 이어 받기(#658)', () => {
  it('먼저 받은 200 응답이 있으면 다시 요청하지 않고 그 값을 쓴다', async () => {
    placeEarly({ success: true, data: ONBOARDING, error: null });
    const requests = countRequests();

    const session = await createTestQueryClient().fetchQuery(sessionQueryOptions());

    expect(session).toEqual({
      memberId: 3,
      signupStatus: 'COMPLETED',
      termsAccepted: true,
      hasDefaultBunch: true,
    });
    expect(requests.count).toBe(0);
  });

  it('먼저 받은 결과가 없거나 실패(null)면 지금처럼 요청한다', async () => {
    placeEarly(null);
    const requests = countRequests();

    await createTestQueryClient().fetchQuery(sessionQueryOptions());

    expect(requests.count).toBe(1);
  });

  it('먼저 받은 결과는 한 번만 쓰고, 다음 세션 확인은 새로 요청한다', async () => {
    placeEarly({ success: true, data: ONBOARDING, error: null });
    const requests = countRequests();
    const client = createTestQueryClient();

    await client.fetchQuery(sessionQueryOptions());
    await client.refetchQueries({ queryKey: sessionQueryOptions().queryKey });

    expect(requests.count).toBe(1);
    expect(takeEarlySession()).toBeUndefined();
  });

  it('먼저 받은 응답이 계약과 다르면 클라이언트 요청과 같은 계약 오류를 낸다', async () => {
    placeEarly({ success: true, data: { memberId: 'x' }, error: null });

    await expect(createTestQueryClient().fetchQuery(sessionQueryOptions())).rejects.toMatchObject({
      name: 'ApiError',
    });
  });

  it('먼저 보낸 요청이 끝나지 않아도 5초 뒤 기존 요청으로 끝난다(무한 대기 없음)', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      Reflect.set(window, GLOBAL_KEY, new Promise(() => {}));
      const requests = countRequests();
      const fetching = createTestQueryClient().fetchQuery(sessionQueryOptions());

      await vi.advanceTimersByTimeAsync(5_000);
      vi.useRealTimers();

      await expect(fetching).resolves.toMatchObject({ memberId: 3 });
      expect(requests.count).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
