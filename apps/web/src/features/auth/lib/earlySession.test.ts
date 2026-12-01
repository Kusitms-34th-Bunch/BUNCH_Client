import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fail, ok } from '@/mocks/lib/envelope';
import { server } from '@/mocks/server';
import { buildEarlySessionScript, takeEarlySession } from './earlySession';

const ENVELOPE = {
  success: true,
  data: { memberId: 1, signupStatus: 'COMPLETED', termsAccepted: true },
  error: null,
};

// 문서가 파싱될 때처럼 운영 빌드와 같은 스크립트 문자열(개발 서버 아님)을 그대로 실행
const runScript = (allowOutsideShell = false) => {
  // eslint-disable-next-line @typescript-eslint/no-implied-eval, @typescript-eslint/no-unsafe-call -- 레이아웃에 넣는 고정 문자열을 그대로 실행해 확인(테스트 전용)
  new Function(buildEarlySessionScript(allowOutsideShell))();
};

afterEach(() => {
  Reflect.deleteProperty(window, 'ReactNativeWebView');
  Reflect.deleteProperty(window, '__bunchEarlySession');
});

describe('earlySession 인라인 스크립트(#658)', () => {
  it('쉘 안이면 세션 확인을 보내고 200 본문을 한 번만 꺼낼 수 있다', async () => {
    Reflect.set(window, 'ReactNativeWebView', {});
    server.use(http.get('/api/members/me/onboarding', () => ok(ENVELOPE.data)));

    runScript();

    await expect(takeEarlySession()).resolves.toEqual(ENVELOPE);
    expect(takeEarlySession()).toBeUndefined();
  });

  it('401·네트워크 오류는 null로 두어 클라이언트가 다시 요청하게 한다', async () => {
    Reflect.set(window, 'ReactNativeWebView', {});
    server.use(http.get('/api/members/me/onboarding', () => fail(401, 'AUTH_001')));
    runScript();
    await expect(takeEarlySession()).resolves.toBeNull();

    server.use(http.get('/api/members/me/onboarding', () => HttpResponse.error()));
    runScript();
    await expect(takeEarlySession()).resolves.toBeNull();
  });

  it('쉘 밖(브라우저, 개발 서버 아님)에서는 보내지 않는다', () => {
    runScript();

    expect(takeEarlySession()).toBeUndefined();
  });

  it('개발 서버 스크립트는 쉘 밖에서도 보낸다(브라우저로 확인용)', async () => {
    server.use(http.get('/api/members/me/onboarding', () => ok(ENVELOPE.data)));

    runScript(true);

    await expect(takeEarlySession()).resolves.toEqual(ENVELOPE);
  });

  it('가짜 서버 빌드는 스크립트를 넣지 않는다(서비스 워커 전에 실제 BFF로 새지 않게)', async () => {
    vi.stubEnv('NEXT_PUBLIC_API_MOCKING', 'enabled');
    vi.resetModules();
    try {
      const { EARLY_SESSION_SCRIPT } = await import('./earlySession');
      expect(EARLY_SESSION_SCRIPT).toBeNull();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('쿼리가 취소되면 먼저 보낸 요청을 기다리지 않고 null로 끝낸다', async () => {
    Reflect.set(window, '__bunchEarlySession', new Promise(() => {}));
    const controller = new AbortController();

    const taken = takeEarlySession(controller.signal);
    controller.abort();

    await expect(taken).resolves.toBeNull();
  });

  it('이미 취소된 signal이면 바로 null로 끝낸다', async () => {
    Reflect.set(window, '__bunchEarlySession', new Promise(() => {}));

    await expect(takeEarlySession(AbortSignal.abort())).resolves.toBeNull();
  });
});
