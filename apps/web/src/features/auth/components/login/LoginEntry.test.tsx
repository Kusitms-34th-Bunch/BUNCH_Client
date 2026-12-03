import type * as DesignSystem from '@app/design-system';
import type { ReactElement } from 'react';
import { act, render as renderUi, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueryWrapper } from '@/shared/query/testing';
import {
  LOGIN_FAILURE_MESSAGE,
  LOGIN_PENDING_MESSAGE,
  STATUS_CHECK_FAILURE_MESSAGE,
  type SocialLoginResult,
} from '../../hooks/useSocialLogin';
import { LoginEntry } from './LoginEntry';

const push = vi.fn();
const replace = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, replace }) }));

// 배경을 누가 그리는지(쉘 응답)는 hook 테스트가 맡고, 여기서는 결과별 화면만 확인
const background = vi.hoisted((): { source: 'pending' | 'native' | 'web' } => ({ source: 'web' }));
vi.mock('../../hooks/useNativeLoginBackground', () => ({
  useNativeLoginBackground: () => background.source,
}));
const NEXT_PATH = '/next';
const DESTINATIONS = {
  bunchHome: '/bunch',
  bunchStart: '/onboarding',
  inviteEntry: '/onboarding/join/enter',
};

// 로그인 뒤 도착 화면 조회가 세션 캐시(Query)를 쓰므로 Provider 안에서 그림
const render = (ui: ReactElement) => renderUi(ui, { wrapper: createQueryWrapper() });
const resolveNextPath = () => Promise.resolve(NEXT_PATH);

type ToastArgs = Parameters<typeof DesignSystem.toast>;
const toast = vi.fn<(..._args: ToastArgs) => void>();
// 토스트 표시는 DS의 `toast()` 담당이라 호출 인자만 확인
vi.mock('@app/design-system', async (importOriginal) => ({
  ...(await importOriginal<typeof DesignSystem>()),
  toast: (...args: ToastArgs) => toast(...args),
}));

const kakao = () => screen.getByRole('button', { name: '카카오 로그인' });
const google = () => screen.getByRole('button', { name: 'Google로 계속하기' });
const apple = () => screen.getByRole('button', { name: 'Apple로 계속하기' });

// 로그인 요청이 끝나는 시점을 테스트가 정하도록 미뤄 둔 Promise
const deferredSignIn = () => {
  let settle!: (_result: SocialLoginResult | Error) => void;
  const signIn = vi.fn(
    () =>
      new Promise<SocialLoginResult>((resolve, reject) => {
        settle = (result) => (result instanceof Error ? reject(result) : resolve(result));
      }),
  );
  const settleAndFlush = (result: SocialLoginResult | Error) =>
    act(async () => {
      settle(result);
      await Promise.resolve();
    });
  return { signIn, settle: settleAndFlush };
};

describe('LoginEntry', () => {
  // 영상·화면 상태 spy가 실패한 테스트에서 다음 테스트로 새지 않게 되돌림
  afterEach(() => vi.restoreAllMocks());

  beforeEach(() => {
    toast.mockClear();
    push.mockClear();
    replace.mockClear();
    background.source = 'web';
  });

  it('iOS 쉘이 배경 영상을 맡으면 웹 영상·첫 프레임·바탕을 빼고 겹침만 그린다', () => {
    background.source = 'native';
    const { container } = render(
      <LoginEntry destinations={DESTINATIONS} resolveNextPath={resolveNextPath} />,
    );
    const layer = screen.getByTestId('login-background');

    expect(container.querySelector('video')).toBeNull();
    expect(layer.style.backgroundImage).toBe('');
    expect(layer.className).not.toContain('bg-primitive-gray-900');
    // 겹침은 바깥 틀(AppFrame)이 Safe Area까지 그리도록 표식만 둠(화면 안 겹침은 전환 중 WebKit이 잘라 그림, #605)
    expect(layer.querySelector('.bg-linear-to-b')).toBeNull();
    expect(container.querySelector('[data-app-background="login-video"]')).not.toBeNull();
  });

  it('쉘에 물어보는 동안에도 첫 프레임·겹침을 바깥 틀(AppFrame)에 맡겨 위아래와 가운데가 함께 바뀐다', () => {
    background.source = 'pending';
    const { container } = render(
      <LoginEntry destinations={DESTINATIONS} resolveNextPath={resolveNextPath} />,
    );
    const layer = screen.getByTestId('login-background');

    expect(container.querySelector('video')).toBeNull();
    expect(layer.style.backgroundImage).toBe('');
    expect(layer.hasAttribute('data-login-poster')).toBe(true);
    expect(container.querySelector('[data-app-background="login-video"]')).not.toBeNull();
  });

  it('쉘이 영상을 맡은 뒤에도 영상 첫 프레임이 나올 시간 동안 첫 프레임 표식을 두었다가 걷는다', () => {
    vi.useFakeTimers();
    try {
      background.source = 'native';
      render(<LoginEntry destinations={DESTINATIONS} resolveNextPath={resolveNextPath} />);
      const layer = screen.getByTestId('login-background');

      expect(layer.hasAttribute('data-login-poster')).toBe(true);
      act(() => {
        vi.advanceTimersByTime(399);
      });
      expect(layer.hasAttribute('data-login-poster')).toBe(true);
      act(() => {
        vi.advanceTimersByTime(1);
      });
      expect(layer.hasAttribute('data-login-poster')).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('쉘에 다시 물어 영상을 새로 깔면 첫 프레임 표식을 다시 400ms 둔다', () => {
    vi.useFakeTimers();
    try {
      background.source = 'native';
      const { rerender } = render(
        <LoginEntry destinations={DESTINATIONS} resolveNextPath={resolveNextPath} />,
      );
      act(() => {
        vi.advanceTimersByTime(400);
      });
      background.source = 'pending';
      rerender(<LoginEntry destinations={DESTINATIONS} resolveNextPath={resolveNextPath} />);
      background.source = 'native';
      rerender(<LoginEntry destinations={DESTINATIONS} resolveNextPath={resolveNextPath} />);
      const layer = screen.getByTestId('login-background');

      expect(layer.hasAttribute('data-login-poster')).toBe(true);
      act(() => {
        vi.advanceTimersByTime(399);
      });
      expect(layer.hasAttribute('data-login-poster')).toBe(true);
      act(() => {
        vi.advanceTimersByTime(1);
      });
      expect(layer.hasAttribute('data-login-poster')).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('웹 영상이면 첫 프레임 표식 없이 화면 안에 그린다', () => {
    render(<LoginEntry destinations={DESTINATIONS} resolveNextPath={resolveNextPath} />);

    expect(screen.getByTestId('login-background').hasAttribute('data-login-poster')).toBe(false);
  });

  it('워드마크를 제목으로, 본문 영역(main)을 가진다', () => {
    render(<LoginEntry destinations={DESTINATIONS} resolveNextPath={resolveNextPath} />);

    expect(screen.getByRole('heading', { level: 1, name: 'Bunch' })).toBeTruthy();
    expect(screen.getByRole('main')).toBeTruthy();
  });

  it('배경 영상은 소리 없이 반복 재생되고(iOS 자동 재생 조건) 화면 낭독에서 빠진다', () => {
    const { container } = render(
      <LoginEntry destinations={DESTINATIONS} resolveNextPath={resolveNextPath} />,
    );
    const video = container.querySelector('video')!;

    expect(video.autoplay).toBe(true);
    expect(video.muted).toBe(true);
    expect(video.hasAttribute('playsinline')).toBe(true);
    expect(video.loop).toBe(true);
    expect(video.closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it('화면 안에서 이동해 와도(로그아웃 뒤) 소리를 끈 다음에 직접 재생한다', () => {
    const atPlay: { muted: boolean; defaultMuted: boolean }[] = [];
    // 재생을 부르는 순간의 영상 상태를 기록
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => {
      const video = document.querySelector('video')!;
      atPlay.push({ muted: video.muted, defaultMuted: video.defaultMuted });
      return Promise.resolve();
    });
    render(<LoginEntry destinations={DESTINATIONS} resolveNextPath={resolveNextPath} />);

    expect(atPlay).toEqual([{ muted: true, defaultMuted: true }]);
  });

  it('재생 중이 아닐 때는 첫 프레임 덮개로 영상(iOS 재생 버튼)을 가리고, 재생되면 걷고, 멈추면 다시 덮는다', () => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() =>
      Promise.reject(new Error('NotAllowedError')),
    );
    const { container } = render(
      <LoginEntry destinations={DESTINATIONS} resolveNextPath={resolveNextPath} />,
    );
    const video = container.querySelector('video')!;
    const cover = () => screen.queryByTestId('login-video-cover');
    expect(cover()?.style.backgroundImage).toContain('/videos/login-poster.jpg');

    act(() => {
      video.dispatchEvent(new Event('playing'));
    });
    expect(cover()).toBeNull();

    act(() => {
      video.dispatchEvent(new Event('pause'));
    });
    expect(cover()).not.toBeNull();
  });

  it('동작 줄이기가 꺼져 영상이 새로 생기면 다시 재생하고, 재생 전까지 덮개부터 보인다', () => {
    const listeners = new Set<() => void>();
    let reduce = false;
    vi.stubGlobal('matchMedia', () => ({
      get matches() {
        return reduce;
      },
      addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
      removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
    }));
    const play = vi
      .spyOn(HTMLMediaElement.prototype, 'play')
      .mockImplementation(() => Promise.resolve());
    const setReduce = (value: boolean) =>
      act(() => {
        reduce = value;
        listeners.forEach((listener) => listener());
      });
    try {
      const { container } = render(
        <LoginEntry destinations={DESTINATIONS} resolveNextPath={resolveNextPath} />,
      );
      act(() => {
        container.querySelector('video')!.dispatchEvent(new Event('playing'));
      });
      play.mockClear();

      setReduce(true);
      expect(container.querySelector('video')).toBeNull();
      setReduce(false);

      expect(play).toHaveBeenCalledTimes(1);
      expect(screen.queryByTestId('login-video-cover')).not.toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('동작 줄이기 설정이면 배경 영상을 그리지 않는다(첫 프레임 배경만 남음)', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('reduce'),
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    try {
      const { container } = render(
        <LoginEntry destinations={DESTINATIONS} resolveNextPath={resolveNextPath} />,
      );

      expect(container.querySelector('video')).toBeNull();
      expect(
        (container.querySelector('[aria-hidden="true"]') as HTMLElement).style.backgroundImage,
      ).toContain('/videos/login-poster.jpg');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('로그인 버튼을 카카오 → Google → Apple 순서로만 보여 준다', () => {
    render(<LoginEntry destinations={DESTINATIONS} resolveNextPath={resolveNextPath} />);

    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual([
      '카카오 로그인',
      'Google로 계속하기',
      'Apple로 계속하기',
    ]);
  });

  it.each([
    ['kakao', kakao],
    ['google', google],
    ['apple', apple],
  ] as const)('%s 버튼을 누르면 그 소셜로 로그인을 시작한다', async (provider, button) => {
    const { signIn } = deferredSignIn();
    render(
      <LoginEntry destinations={DESTINATIONS} signIn={signIn} resolveNextPath={resolveNextPath} />,
    );

    await userEvent.click(button());

    expect(signIn).toHaveBeenCalledWith(provider);
    expect(signIn).toHaveBeenCalledTimes(1);
  });

  it('진행 중에는 누른 버튼만 진행 표시가 되고 나머지 둘은 비활성화된다', async () => {
    const { signIn } = deferredSignIn();
    render(
      <LoginEntry destinations={DESTINATIONS} signIn={signIn} resolveNextPath={resolveNextPath} />,
    );

    await userEvent.click(google());

    expect(google().getAttribute('aria-busy')).toBe('true');
    expect(google().hasAttribute('disabled')).toBe(false);
    expect(kakao().hasAttribute('disabled')).toBe(true);
    expect(apple().hasAttribute('disabled')).toBe(true);
  });

  it('진행 중에 같은 버튼을 다시 눌러도 첫 탭만 처리한다', async () => {
    const { signIn } = deferredSignIn();
    render(
      <LoginEntry destinations={DESTINATIONS} signIn={signIn} resolveNextPath={resolveNextPath} />,
    );

    await userEvent.dblClick(kakao());
    await userEvent.click(kakao());

    expect(signIn).toHaveBeenCalledTimes(1);
  });

  it('로그인 중 다른 앱으로 가면 배경 영상을 멈추고, 실패해 남으면 다시 재생한다', async () => {
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    const play = vi
      .spyOn(HTMLMediaElement.prototype, 'play')
      .mockImplementation(() => Promise.resolve());
    const visibility = vi.spyOn(document, 'visibilityState', 'get');
    const { signIn, settle } = deferredSignIn();
    render(
      <LoginEntry destinations={DESTINATIONS} signIn={signIn} resolveNextPath={resolveNextPath} />,
    );

    await userEvent.click(kakao());
    visibility.mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(pause).toHaveBeenCalledTimes(1);

    visibility.mockReturnValue('visible');
    await settle(new Error('인증 실패'));
    expect(play).toHaveBeenCalled();
  });

  it('로그인에 성공하면 돌아온 뒤에도 영상을 다시 재생하지 않는다', async () => {
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    const play = vi
      .spyOn(HTMLMediaElement.prototype, 'play')
      .mockImplementation(() => Promise.resolve());
    const visibility = vi.spyOn(document, 'visibilityState', 'get');
    const { signIn, settle } = deferredSignIn();
    render(
      <LoginEntry destinations={DESTINATIONS} signIn={signIn} resolveNextPath={resolveNextPath} />,
    );
    // 처음 그릴 때의 자동 재생 호출은 제외
    play.mockClear();

    await userEvent.click(kakao());
    visibility.mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    visibility.mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    await settle('success');

    await waitFor(() => expect(push).toHaveBeenCalledWith(NEXT_PATH));
    expect(play).not.toHaveBeenCalled();
  });

  it('로그인 중이 아닐 때 앱을 나갔다 돌아와 영상이 멈춰 있으면 다시 재생한다', () => {
    const play = vi
      .spyOn(HTMLMediaElement.prototype, 'play')
      .mockImplementation(() => Promise.resolve());
    const paused = vi.spyOn(HTMLMediaElement.prototype, 'paused', 'get').mockReturnValue(true);
    const visibility = vi.spyOn(document, 'visibilityState', 'get');
    render(<LoginEntry destinations={DESTINATIONS} resolveNextPath={resolveNextPath} />);
    play.mockClear();

    visibility.mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(play).not.toHaveBeenCalled();

    visibility.mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(play).toHaveBeenCalledTimes(1);

    // 이미 재생 중이면 다시 부르지 않음
    paused.mockReturnValue(false);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(play).toHaveBeenCalledTimes(1);
  });

  it('로그인 중이 아니면 화면을 벗어나도 영상을 멈추지 않는다', () => {
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    render(<LoginEntry destinations={DESTINATIONS} resolveNextPath={resolveNextPath} />);

    document.dispatchEvent(new Event('visibilitychange'));
    expect(pause).not.toHaveBeenCalled();
  });

  it('실패하면 안내 토스트를 보이고 버튼이 처음 상태로 돌아온다', async () => {
    const { signIn, settle } = deferredSignIn();
    render(
      <LoginEntry destinations={DESTINATIONS} signIn={signIn} resolveNextPath={resolveNextPath} />,
    );

    await userEvent.click(kakao());
    await settle(new Error('인증 실패'));

    expect(toast).toHaveBeenCalledWith(LOGIN_FAILURE_MESSAGE);
    expect(kakao().hasAttribute('aria-busy')).toBe(false);
    expect(google().hasAttribute('disabled')).toBe(false);
    expect(apple().hasAttribute('disabled')).toBe(false);
  });

  it('실패한 뒤에는 다시 로그인을 시도할 수 있다', async () => {
    const { signIn, settle } = deferredSignIn();
    render(
      <LoginEntry destinations={DESTINATIONS} signIn={signIn} resolveNextPath={resolveNextPath} />,
    );

    await userEvent.click(kakao());
    await settle(new Error('인증 실패'));
    await userEvent.click(apple());

    expect(signIn).toHaveBeenCalledTimes(2);
    expect(signIn).toHaveBeenLastCalledWith('apple');
  });

  it('사용자가 로그인 창을 닫으면 실패와 같은 토스트를 보이고 처음 상태로 돌아온다', async () => {
    const { signIn, settle } = deferredSignIn();
    render(
      <LoginEntry destinations={DESTINATIONS} signIn={signIn} resolveNextPath={resolveNextPath} />,
    );

    await userEvent.click(google());
    await settle('cancelled');

    expect(push).not.toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith(LOGIN_FAILURE_MESSAGE);
    expect(google().hasAttribute('aria-busy')).toBe(false);
    expect(kakao().hasAttribute('disabled')).toBe(false);
  });

  it('성공하면 다음 화면으로 이동하고 이동이 끝날 때까지 버튼을 잠근 채 둔다', async () => {
    const { signIn, settle } = deferredSignIn();
    render(
      <LoginEntry destinations={DESTINATIONS} signIn={signIn} resolveNextPath={resolveNextPath} />,
    );

    await userEvent.click(kakao());
    await settle('success');

    await waitFor(() => expect(push).toHaveBeenCalledWith(NEXT_PATH));
    expect(toast).not.toHaveBeenCalled();
    expect(kakao().getAttribute('aria-busy')).toBe('true');
    expect(google().hasAttribute('disabled')).toBe(true);
  });

  it('로그인 뒤 도착 화면을 정하는 동안에도 버튼을 잠근 채 두고, 정해지면 그 화면으로 이동한다', async () => {
    let resolvePath!: (_path: string) => void;
    const pendingPath = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          resolvePath = resolve;
        }),
    );
    render(
      <LoginEntry
        destinations={DESTINATIONS}
        signIn={() => Promise.resolve('success')}
        resolveNextPath={pendingPath}
      />,
    );

    await userEvent.click(kakao());
    await waitFor(() => expect(pendingPath).toHaveBeenCalledTimes(1));

    expect(push).not.toHaveBeenCalled();
    expect(kakao().getAttribute('aria-busy')).toBe('true');
    expect(google().hasAttribute('disabled')).toBe(true);

    resolvePath('/signup/profile');
    await waitFor(() => expect(push).toHaveBeenCalledWith('/signup/profile'));
  });

  it('이동 방법이 replace이면 기록을 남기지 않고 이동한다(가입 완료 사용자)', async () => {
    render(
      <LoginEntry
        destinations={DESTINATIONS}
        signIn={() => Promise.resolve('success')}
        resolveNextPath={() => Promise.resolve({ path: '/bunch', replace: true })}
      />,
    );

    await userEvent.click(kakao());

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/bunch'));
    expect(push).not.toHaveBeenCalled();
  });

  it('로그인은 됐지만 가입 상태를 읽지 못하면 안내 토스트를 보이고 이동 없이 처음 상태로 돌아온다', async () => {
    render(
      <LoginEntry
        destinations={DESTINATIONS}
        signIn={() => Promise.resolve('success')}
        resolveNextPath={() => Promise.reject(new Error('조회 실패'))}
      />,
    );

    await userEvent.click(kakao());

    await waitFor(() => expect(toast).toHaveBeenCalledWith(STATUS_CHECK_FAILURE_MESSAGE));
    expect(toast).not.toHaveBeenCalledWith(LOGIN_FAILURE_MESSAGE);
    expect(push).not.toHaveBeenCalled();
    expect(kakao().hasAttribute('aria-busy')).toBe(false);
    expect(google().hasAttribute('disabled')).toBe(false);
  });

  it('앱 밖(브라우저)에서 눌러 쉘 로그인을 쓸 수 없으면 실패 토스트를 보이고 처음 상태로 돌아온다', async () => {
    render(<LoginEntry destinations={DESTINATIONS} resolveNextPath={resolveNextPath} />);

    await userEvent.click(kakao());

    expect(toast).toHaveBeenCalledWith(LOGIN_FAILURE_MESSAGE);
    expect(push).not.toHaveBeenCalled();
    expect(kakao().hasAttribute('aria-busy')).toBe(false);
    expect(google().hasAttribute('disabled')).toBe(false);
    expect(apple().hasAttribute('disabled')).toBe(false);
  });

  it('진행 중에는 상태를 말로 알리고, 끝나면 비운다', async () => {
    const { signIn, settle } = deferredSignIn();
    render(
      <LoginEntry destinations={DESTINATIONS} signIn={signIn} resolveNextPath={resolveNextPath} />,
    );
    expect(screen.getByRole('status').textContent).toBe('');

    await userEvent.click(apple());
    expect(screen.getByRole('status').textContent).toBe(LOGIN_PENDING_MESSAGE);

    await settle('cancelled');
    expect(screen.getByRole('status').textContent).toBe('');
  });

  it('앱 아이콘은 장식이라 이름이 없고 로고만 이미지 이름을 가진다', () => {
    render(<LoginEntry destinations={DESTINATIONS} resolveNextPath={resolveNextPath} />);

    expect(screen.getAllByRole('img').map((img) => img.getAttribute('alt'))).toEqual(['Bunch']);
  });
});
