import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const posthog = vi.hoisted(() => {
  const state = { optedIn: false };
  return {
    state,
    init: vi.fn(),
    has_opted_in_capturing: vi.fn(() => state.optedIn),
    opt_in_capturing: vi.fn(() => {
      state.optedIn = true;
    }),
    opt_out_capturing: vi.fn(() => {
      state.optedIn = false;
    }),
    reset: vi.fn(),
    stopSessionRecording: vi.fn(),
    startSessionRecording: vi.fn(),
    capture: vi.fn(),
  };
});
vi.mock('posthog-js', () => ({ default: posthog }));

const load = () => import('./posthog');

beforeEach(() => {
  posthog.state.optedIn = false;
  window.localStorage.clear();
  [
    posthog.init,
    posthog.opt_in_capturing,
    posthog.opt_out_capturing,
    posthog.reset,
    posthog.stopSessionRecording,
    posthog.startSessionRecording,
    posthog.capture,
  ].forEach((fn) => fn.mockClear());
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('NEXT_PUBLIC_API_MOCKING', '');
  vi.stubEnv('NEXT_PUBLIC_POSTHOG_KEY', 'phc_test');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('PostHog 제품 분석', () => {
  it('키가 없으면 SDK를 초기화하지 않고 동의도 무시한다', async () => {
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_KEY', '');
    const { setAnalyticsConsent } = await load();

    await setAnalyticsConsent('1');

    expect(posthog.init).not.toHaveBeenCalled();
    expect(posthog.opt_in_capturing).not.toHaveBeenCalled();
  });

  it.each([
    ['개발 빌드', 'development', ''],
    ['가짜 서버 빌드', 'production', 'enabled'],
  ])('%s는 키가 있어도 수집하지 않는다(운영 지표에 섞이지 않게)', async (_, nodeEnv, mocking) => {
    vi.stubEnv('NODE_ENV', nodeEnv);
    vi.stubEnv('NEXT_PUBLIC_API_MOCKING', mocking);
    const { setAnalyticsConsent } = await load();

    await setAnalyticsConsent('1');

    expect(posthog.init).not.toHaveBeenCalled();
  });

  it('동의하지 않았으면 SDK를 불러오지 않는다(이전 사용자의 저장된 동의로 먼저 수집되지 않게)', async () => {
    const { setAnalyticsConsent } = await load();

    await setAnalyticsConsent(null);

    expect(posthog.init).not.toHaveBeenCalled();
  });

  it('동의 전 꺼짐·글자와 개인 속성 제외·글자·입력값·사진을 가린 녹화로 한 번만 초기화한다', async () => {
    const { maskReplayAttribute, setAnalyticsConsent } = await load();

    await Promise.all([setAnalyticsConsent('1'), setAnalyticsConsent('1')]);

    expect(posthog.init).toHaveBeenCalledOnce();
    expect(posthog.init).toHaveBeenCalledWith(
      'phc_test',
      expect.objectContaining({
        api_host: 'https://us.i.posthog.com',
        defaults: '2026-08-30',
        opt_out_capturing_by_default: true,
        mask_all_text: true,
        capture_dead_clicks: true,
        autocapture: {
          element_attribute_ignorelist: expect.arrayContaining([
            'src',
            'alt',
            'href',
            'aria-label',
          ]) as string[],
        },
        session_recording: expect.objectContaining({
          maskAllInputs: true,
          maskTextSelector: '*',
          blockSelector: 'img, picture, video, canvas, input[type=file], input[type=hidden]',
          maskAttributeFn: maskReplayAttribute,
          recordHeaders: false,
          recordBody: false,
          captureCanvas: { recordCanvas: false },
        }) as object,
        enable_recording_console_log: false,
        capture_exceptions: false,
        disable_surveys: true,
        capture_performance: false,
      }),
    );
  });

  it('약관에 동의한 회원이면 켜고, 아니면 끄고 익명 ID를 새로 만든다', async () => {
    const { setAnalyticsConsent } = await load();

    await setAnalyticsConsent('1');
    expect(posthog.opt_in_capturing).toHaveBeenCalledOnce();

    // 이미 켜져 있으면 다시 부르지 않음
    await setAnalyticsConsent('1');
    expect(posthog.opt_in_capturing).toHaveBeenCalledOnce();

    posthog.reset.mockClear();
    await setAnalyticsConsent(null);
    expect(posthog.opt_out_capturing).toHaveBeenCalledOnce();
    expect(posthog.reset).toHaveBeenCalledOnce();
  });

  it('로그아웃(문서 새로 열림) 뒤 다른 회원이 동의하면 이전 회원의 익명 ID를 이어 쓰지 않는다', async () => {
    // 회원 1이 동의한 기기: 동의는 SDK 저장소에 남아 있음
    await (await load()).setAnalyticsConsent('1');
    vi.resetModules();
    posthog.state.optedIn = true;
    posthog.reset.mockClear();
    posthog.opt_in_capturing.mockClear();

    const next = await load();
    await next.setAnalyticsConsent(null);
    // 새 문서에서 비로그인이면 SDK를 불러오지 않음
    expect(posthog.reset).not.toHaveBeenCalled();

    posthog.reset.mockImplementationOnce(() => {
      posthog.state.optedIn = false;
    });
    await next.setAnalyticsConsent('2');
    // 회원이 바뀌어 reset 뒤 opt_in(순서 중요)
    expect(posthog.reset).toHaveBeenCalledOnce();
    expect(posthog.opt_in_capturing).toHaveBeenCalledOnce();
    expect(posthog.reset.mock.invocationCallOrder[0]).toBeLessThan(
      posthog.opt_in_capturing.mock.invocationCallOrder[0]!,
    );
  });

  it('같은 회원이 다시 열면 익명 ID를 유지한다', async () => {
    await (await load()).setAnalyticsConsent('1');
    vi.resetModules();
    posthog.reset.mockClear();

    await (await load()).setAnalyticsConsent('1');

    expect(posthog.reset).not.toHaveBeenCalled();
  });

  it('SDK를 받지 못했으면 다음 동의 때 다시 불러온다', async () => {
    const { setAnalyticsConsent } = await load();
    posthog.init.mockImplementationOnce(() => {
      throw new Error('chunk');
    });

    await expect(setAnalyticsConsent('1')).rejects.toThrow('chunk');
    await setAnalyticsConsent('1');

    expect(posthog.init).toHaveBeenCalledTimes(2);
    expect(posthog.opt_in_capturing).toHaveBeenCalledOnce();
  });

  it('보내기 전 주소·경로에서 query·hash를 지우고 숫자 ID를 감춘다(초대 코드, 회원 ID 등)', async () => {
    const { sanitizeAnalyticsEvent } = await load();

    const event = sanitizeAnalyticsEvent({
      uuid: '1',
      event: '$pageview',
      properties: {
        $current_url: 'https://bunch-web.vercel.app/members/42?code=SECRET#x',
        $referrer: 'https://example.com/a?token=abc',
        $pathname: '/bunch/drafts/7/photos/9',
        $elements_chain: 'a:href="/members/42?code=SECRET"nth-child="1"',
        $heatmap_data: {
          'https://bunch-web.vercel.app/members/42?code=A': [{ x: 1 }],
          'https://bunch-web.vercel.app/members/43#b': [{ x: 2 }],
        },
        count: 3,
        label: 'plain',
      },
      $set_once: { $initial_current_url: 'https://bunch-web.vercel.app/?code=SECRET' },
    });

    expect(event?.properties).toEqual({
      $current_url: 'https://bunch-web.vercel.app/members/:id',
      $referrer: 'https://example.com/a',
      $pathname: '/bunch/drafts/:id/photos/:id',
      $elements_chain: 'a:href="/members/:id"nth-child="1"',
      $heatmap_data: { 'https://bunch-web.vercel.app/members/:id': [{ x: 1 }, { x: 2 }] },
      count: 3,
      label: 'plain',
    });
    expect(event?.$set_once).toEqual({ $initial_current_url: 'https://bunch-web.vercel.app/' });
    expect(sanitizeAnalyticsEvent(null)).toBeNull();
  });

  it('초대 링크의 토큰(/invite/{토큰})도 주소·이전 주소·누른 링크에서 감춘다', async () => {
    const { sanitizeAnalyticsEvent } = await load();

    const event = sanitizeAnalyticsEvent({
      uuid: '1',
      event: '$pageview',
      properties: {
        $current_url: 'https://bunch-web.vercel.app/invite/Ab3_-xYz9QwErTy',
        $pathname: '/invite/Ab3_-xYz9QwErTy',
        $referrer: 'https://bunch-web.vercel.app/invite/Ab3_-xYz9QwErTy?from=kakao',
        $elements_chain: 'a:href="/invite/Ab3_-xYz9QwErTy"nth-child="1"',
      },
    });

    expect(event?.properties).toEqual({
      $current_url: 'https://bunch-web.vercel.app/invite/:token',
      $pathname: '/invite/:token',
      $referrer: 'https://bunch-web.vercel.app/invite/:token',
      $elements_chain: 'a:href="/invite/:token"nth-child="1"',
    });
  });

  it('경로 앞이 아닌 곳의 invite 조각은 감추지 않는다', async () => {
    const { sanitizeAnalyticsEvent } = await load();

    const event = sanitizeAnalyticsEvent({
      uuid: '1',
      event: '$pageview',
      properties: { $pathname: '/onboarding/invite/share' },
    });

    expect(event?.properties).toEqual({ $pathname: '/onboarding/invite/share' });
  });

  it('동의가 정해지기 전에 나온 성능 지표는 모아 두었다가 동의한 회원이면 보내고, 그 뒤 지표는 바로 보낸다', async () => {
    const { captureWebVital, setAnalyticsConsent } = await load();

    captureWebVital({ metric: 'LCP', value: 1200 });
    captureWebVital({ metric: 'FCP', value: 800 });
    expect(posthog.capture).not.toHaveBeenCalled();

    await setAnalyticsConsent('1');
    expect(posthog.capture).toHaveBeenCalledWith('web_vitals', { metric: 'LCP', value: 1200 });
    expect(posthog.capture).toHaveBeenCalledWith('web_vitals', { metric: 'FCP', value: 800 });

    captureWebVital({ metric: 'INP', value: 90 });
    expect(posthog.capture).toHaveBeenLastCalledWith('web_vitals', { metric: 'INP', value: 90 });
  });

  it('동의하지 않았으면 모아 둔 성능 지표를 보내지 않고 버린다', async () => {
    const { captureWebVital, setAnalyticsConsent } = await load();

    captureWebVital({ metric: 'LCP', value: 1200 });
    await setAnalyticsConsent(null);
    captureWebVital({ metric: 'CLS', value: 0.02 });

    expect(posthog.init).not.toHaveBeenCalled();
    expect(posthog.capture).not.toHaveBeenCalled();
  });

  it('동의하지 않은 동안 나온 성능 지표는 같은 문서에서 나중에 동의해도 보내지 않는다', async () => {
    const { captureWebVital, setAnalyticsConsent } = await load();

    await setAnalyticsConsent(null);
    captureWebVital({ metric: 'CLS', value: 0.02 });
    await setAnalyticsConsent('1');
    expect(posthog.capture).not.toHaveBeenCalled();

    captureWebVital({ metric: 'INP', value: 90 });
    expect(posthog.capture).toHaveBeenCalledWith('web_vitals', { metric: 'INP', value: 90 });
  });

  it('SDK를 불러오는 사이 미동의로 바뀌면 앞선 동의 호출은 수집을 켜지 않고 그사이 지표도 보내지 않는다', async () => {
    const { captureWebVital, setAnalyticsConsent } = await load();

    const consent = setAnalyticsConsent('1');
    const revoke = setAnalyticsConsent(null);
    captureWebVital({ metric: 'LCP', value: 1200 });
    await Promise.all([consent, revoke]);

    expect(posthog.opt_in_capturing).not.toHaveBeenCalled();
    expect(posthog.capture).not.toHaveBeenCalled();
  });

  it('동의를 거둔 뒤의 성능 지표는 보내지 않는다', async () => {
    const { captureWebVital, setAnalyticsConsent } = await load();

    await setAnalyticsConsent('1');
    await setAnalyticsConsent(null);
    captureWebVital({ metric: 'LCP', value: 1200 });

    expect(posthog.capture).not.toHaveBeenCalled();
  });

  it('성능 지표의 경로도 보내기 전에 숫자 ID와 초대 토큰을 감춘다', async () => {
    const { sanitizeAnalyticsEvent } = await load();

    const sent = sanitizeAnalyticsEvent({
      uuid: '1',
      event: 'web_vitals',
      properties: { metric: 'LCP', path: '/bunch/12/bundles/34' },
    });
    const invite = sanitizeAnalyticsEvent({
      uuid: '2',
      event: 'web_vitals',
      properties: { metric: 'LCP', path: '/invite/abcDEF123' },
    });

    expect(sent?.properties.path).toBe('/bunch/:id/bundles/:id');
    expect(invite?.properties.path).toBe('/invite/:token');
  });

  it('동의한 회원의 SDK를 불러오는 동안 나온 성공 이벤트는 켜진 뒤 보낸다', async () => {
    const { captureProductEvent, setAnalyticsConsent } = await load();

    const consent = setAnalyticsConsent('1');
    captureProductEvent('signup_completed');
    expect(posthog.capture).not.toHaveBeenCalled();
    await consent;

    expect(posthog.capture).toHaveBeenCalledWith('signup_completed', undefined);
  });

  it('불러오는 사이 동의를 거두거나 회원이 바뀌면 보관한 성공 이벤트를 버린다', async () => {
    const { captureProductEvent, setAnalyticsConsent } = await load();

    const first = setAnalyticsConsent('1');
    captureProductEvent('signup_completed');
    const withdrawn = setAnalyticsConsent(null);
    await Promise.all([first, withdrawn]);

    const second = setAnalyticsConsent('1');
    captureProductEvent('bunch_created');
    const other = setAnalyticsConsent('2');
    await Promise.all([second, other]);

    expect(posthog.capture).not.toHaveBeenCalled();
  });

  it('핵심 동작 성공 이벤트는 동의한 회원만 이름과 개수로 보낸다', async () => {
    const { captureProductEvent, setAnalyticsConsent } = await load();

    captureProductEvent('bunch_created');
    expect(posthog.capture).not.toHaveBeenCalled();

    await setAnalyticsConsent('1');
    captureProductEvent('photos_uploaded', { count: 3 });
    expect(posthog.capture).toHaveBeenCalledWith('photos_uploaded', { count: 3 });

    await setAnalyticsConsent(null);
    captureProductEvent('comment_created');
    expect(posthog.capture).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['aria-label', '여름 여행 번치', '*'],
    ['data-text', '여름 외 2명', '*'],
    ['data-hero-placeholder', 'https://cdn/a.jpg?sig=1', '*'],
    ['href', '/invite/abc', '*'],
    ['class', 'flex gap-2', 'flex gap-2'],
    ['data-state', 'open', 'open'],
    ['d', 'M0 0h24v24H0z', 'M0 0h24v24H0z'],
    ['id', 'comment-123', '*'],
    ['id', 'main', 'main'],
    ['_cssText', '.a{color:red}', '.a{color:red}'],
    ['rr_width', '120px', '120px'],
    ['rr_dataURL', 'data:image/png;base64,AAA', '*'],
    ['rr_src', 'https://pay.example/frame?token=1', '*'],
    ['rr_scrollTop', '40', '40'],
  ])('녹화에서 구조·상태 속성만 남긴다: %s', async (name, value, expected) => {
    const { maskReplayAttribute } = await load();
    expect(maskReplayAttribute(name, value)).toBe(expected);
  });

  it.each([
    ['background-image: url("https://cdn/a(1).jpg?sig=X")', 'background-image: none'],
    ["background-image: url('https://cdn/a.jpg')", 'background-image: none'],
    ['background-image: URL(https://cdn/a.jpg)', 'background-image: none'],
    ['background-image: image-set("https://cdn/a.jpg" 1x)', 'background-image: image-set("" 1x)'],
    ['width: 10px; --a: url(x); --b: url(y)', 'width: 10px; --a: none; --b: none'],
  ])('녹화 style에서 주소를 지운다: %s', async (value, expected) => {
    const { maskReplayAttribute } = await load();
    expect(maskReplayAttribute('style', value)).toBe(expected);
  });

  it('녹화의 페이지 주소도 숫자 ID·query·초대 토큰을 감춘다', async () => {
    const { posthogOptions } = await load();
    const mask = posthogOptions.session_recording.maskCapturedNetworkRequestFn;

    expect(mask({ name: 'https://app/members/12?tab=1' } as never)?.name).toBe(
      'https://app/members/:id',
    );
    expect(mask({ name: 'https://app/invite/abc' } as never)?.name).toBe(
      'https://app/invite/:token',
    );
  });

  it('동의를 거두면 녹화도 멈추고, 같은 문서에서 다시 동의하면 되살린다', async () => {
    const { setAnalyticsConsent } = await load();

    await setAnalyticsConsent('1');
    await setAnalyticsConsent(null);

    expect(posthog.stopSessionRecording).toHaveBeenCalledOnce();

    await setAnalyticsConsent('1');
    expect(posthog.startSessionRecording).toHaveBeenCalledTimes(2);
  });
});
