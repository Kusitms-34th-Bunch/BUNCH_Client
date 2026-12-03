'use client';

import { LoginButton } from '@app/design-system/web';
import Image, { type StaticImageData } from 'next/image';
import { useEffect, useState } from 'react';
import wordmarkSvg from '@/shared/assets/images/login/wordmark.svg';
import { PageShell } from '@/shared/components/layout/PageShell';
import { useReducedMotion } from '@/shared/hooks/useReducedMotion';
import type { PostLoginDestinations } from '../../lib/postLoginPath';
import { LOGIN_BACKGROUND_POSTER } from '../../constants/loginBackground';
import { useNativeLoginBackground } from '../../hooks/useNativeLoginBackground';
import {
  LOGIN_PENDING_MESSAGE,
  type SignIn,
  type SocialProvider,
  useSocialLogin,
} from '../../hooks/useSocialLogin';
import { signInWithSocial } from '../../lib/socialSignIn';
import { usePostLoginPath } from '../../queries/session';
import { WebBackgroundVideo } from './WebBackgroundVideo';

// SVG import 타입이 any라 정적 이미지로 명시
const WORDMARK = wordmarkSvg as StaticImageData;

// 첫 진입 모션(디자이너 요청, Figma 값 없음): 워드마크 다음 버튼이 차례로 5px 아래에서 올라오며 나타남
// 번치 만들기 단계 제목과 같은 600ms Slow 곡선, 동작 줄이기에서는 이동 없이 투명도만
const ENTER_MOTION =
  'animate-step-title-in motion-reduce:animate-[page-content-in_600ms_ease-out_both]';
// 인트로에서 넘어오면 페이지가 디졸브로 나타나는 동안(약 250ms) 모션이 지나가 버려서, 워드마크도 조금 늦게 시작
const WORDMARK_DELAY_MS = 200;
const BUTTONS_DELAY_MS = 350;
const BUTTON_STAGGER_MS = 60;
// 쉘이 영상을 깔았다고 답한 뒤 첫 프레임 사진을 남겨 두는 시간: 이전 쉘에서 영상 첫 프레임 전 쉘 바탕(검정)이 비치지 않게(값은 실기기 미검증)
// 새 쉘은 첫 프레임이 그려질 때까지 같은 사진을 직접 덮어 이 값과 무관(LoginBackgroundVideo, #732)
const NATIVE_FIRST_FRAME_MS = 400;

// 순서가 곧 노출 순서(카카오 → Google → Apple)
const PROVIDERS: { provider: SocialProvider; label: string }[] = [
  { provider: 'kakao', label: '카카오 로그인' },
  { provider: 'google', label: 'Google로 계속하기' },
  { provider: 'apple', label: 'Apple로 계속하기' },
];

type LoginEntryProps = {
  /** 소셜 로그인 호출. 기본은 쉘 SDK → BFF 로그인, 테스트에서 대체 */
  signIn?: SignIn | undefined;
  /** 가입을 마친 사용자의 도착 화면 경로(다른 feature 소유라 route가 전달) */
  destinations: PostLoginDestinations;
  /** 로그인 성공 뒤 이동할 경로를 정함. 기본은 서버의 가입 상태에 따른 도착 화면, 테스트에서 대체 */
  resolveNextPath?: (() => Promise<string | { path: string; replace: boolean }>) | undefined;
};

/**
 * 앱을 처음 연 사람이 소셜 계정으로 시작하는 로그인(Entry) 화면
 * 회원가입 버튼 없음. 성공하면 서버의 가입 상태에 따라 약관·프로필·번치 홈·번치 시작 선택으로 이동(접근 제어는 `AuthGate`)
 * 로그인은 쉘의 소셜 SDK로 받은 토큰을 BFF에 보내는 `signInWithSocial`이 처리(브라우저에서는 실패 토스트)
 */
export function LoginEntry({
  signIn = signInWithSocial,
  destinations,
  resolveNextPath,
}: LoginEntryProps) {
  const resolvePostLogin = usePostLoginPath(destinations);
  const { pendingProvider, login } = useSocialLogin(signIn, resolveNextPath ?? resolvePostLogin);
  const reducedMotion = useReducedMotion();
  // 서버·첫 렌더는 동작 줄이기로 취급해 영상은 hydration 뒤에 생김
  const backgroundSource = useNativeLoginBackground(reducedMotion);
  // 쉘에 물어보는 동안(pending)과 쉘 영상(native)은 바깥 틀(AppFrame)이 Safe Area까지 한 번에 그림
  const shellBackground = backgroundSource !== 'web';
  // 쉘 영상이 나올 때까지 바깥 틀에 첫 프레임 사진을 깔아 둠
  const [nativeVideoShown, setNativeVideoShown] = useState(false);
  useEffect(() => {
    if (backgroundSource !== 'native') return;
    const timer = setTimeout(() => setNativeVideoShown(true), NATIVE_FIRST_FRAME_MS);
    return () => {
      clearTimeout(timer);
      setNativeVideoShown(false);
    };
  }, [backgroundSource]);
  const showShellPoster = shellBackground && !(backgroundSource === 'native' && nativeVideoShown);

  return (
    <>
      {/* 화면 전체(Safe Area 포함)를 덮는 배경. 동작 줄이기 설정이면 영상을 받지 않고 첫 프레임만 보임
          첫 프레임을 받기 전에도 흰 화면이 비치지 않게 어두운 바탕색
          iOS 쉘이면(물어보는 중 포함) 첫 프레임(data-login-poster)·겹침을 AppFrame이 그림. 화면 안에 그리면 전환 중 위아래가 따로 바뀜(#605, #732) */}
      <div
        aria-hidden="true"
        data-testid="login-background"
        data-login-poster={showShellPoster ? '' : undefined}
        className={`pointer-events-none fixed inset-y-0 left-1/2 w-full max-w-(--app-max-width) -translate-x-1/2 ${shellBackground ? '' : 'bg-primitive-gray-900 bg-cover bg-center'}`}
        style={shellBackground ? undefined : { backgroundImage: `url(${LOGIN_BACKGROUND_POSTER})` }}
      >
        {backgroundSource === 'web' && !reducedMotion ? (
          <WebBackgroundVideo loggingIn={pendingProvider !== null} />
        ) : null}
        {/* Figma 겹침: 위 절반 검정 30%, 61%부터 60%(30%는 토큰이 없어 가장 가까운 40%)
            쉘 영상이면 AppFrame이 같은 겹침을 그림(전환 중 흐려지는 화면 안의 고정 요소는 WebKit이 Safe Area에서 잘라 그림, #605), 값을 바꾸면 AppFrame도 */}
        {shellBackground ? null : (
          <div className="from-primitive-black-alpha-40 to-primitive-black-alpha-60 absolute inset-0 bg-linear-to-b from-50% to-61%" />
        )}
      </div>
      <PageShell
        className="relative bg-transparent"
        // 네이티브 영상이 Safe Area까지 비치도록 바깥 틀(AppFrame)의 흰 바탕을 걷고 겹침을 그림
        data-app-background={shellBackground ? 'login-video' : undefined}
        bottom={
          // 태블릿은 버튼이 화면 끝까지 늘지 않게 가운데 폭 안(인트로 가이드 버튼과 같은 폭)
          <div className="px-padding-p8 pb-padding-p7 gap-s4 tablet:mx-auto tablet:max-w-120 flex w-full flex-col">
            {PROVIDERS.map(({ provider, label }, index) => {
              const isPending = pendingProvider === provider;
              return (
                // 모션은 감싼 요소에: 버튼에 걸면 끝난 뒤 남는 opacity가 비활성(40%) 표시를 덮음
                <div
                  key={provider}
                  className={ENTER_MOTION}
                  style={{ animationDelay: `${BUTTONS_DELAY_MS + index * BUTTON_STAGGER_MS}ms` }}
                >
                  <LoginButton
                    brand={provider}
                    // 어느 로그인이 진행 중인지 보이도록 진행 중인 버튼은 두고 나머지만 비활성화
                    disabled={pendingProvider !== null && !isPending}
                    aria-busy={isPending || undefined}
                    onClick={() => void login(provider)}
                  >
                    {label}
                  </LoginButton>
                </div>
              );
            })}
            {/* 진행 중인 버튼은 aria-busy만으로는 읽히지 않는 경우가 많아 상태를 음성으로 안내(화면에는 숨김) */}
            <p role="status" className="sr-only">
              {pendingProvider ? LOGIN_PENDING_MESSAGE : ''}
            </p>
          </div>
        }
      >
        {/* 워드마크는 버튼 바로 위(Figma 5878:77389: 워드마크 아래 40, 버튼 간격 8, 버튼 아래 14). 새 디자인은 슬로건 없음 */}
        <div className="px-padding-p8 pb-padding-p18 flex min-h-full flex-col items-center justify-end">
          <h1 className={ENTER_MOTION} style={{ animationDelay: `${WORDMARK_DELAY_MS}ms` }}>
            {/* 태블릿은 인트로 가이드 제목처럼 약 1.3배 */}
            <Image
              src={WORDMARK}
              alt="Bunch"
              width={171}
              height={43}
              priority
              className="tablet:w-56 tablet:h-auto"
            />
          </h1>
        </div>
      </PageShell>
    </>
  );
}
