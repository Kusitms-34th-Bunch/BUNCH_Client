import { readField } from '@/shared/lib/readField';
import { ONBOARDING_PATH } from '../api/onboarding';

/** 첫 문서가 먼저 보낸 세션 확인 요청을 담아 두는 전역 이름 */
export const EARLY_SESSION_KEY = '__bunchEarlySession';

// 먼저 보낸 요청을 기다리는 최대 시간. 넘기면 기존 요청(ky 10초 제한)으로 넘어가 끝없이 기다리지 않음
const EARLY_WAIT_MS = 5_000;

/**
 * 첫 문서에서 JS 번들보다 먼저 세션 확인(`GET /api/members/me/onboarding`)을 시작하는 인라인 스크립트(#658)
 * 200이면 본문(JSON), 그 밖(401·오류)은 `null`. `null`이면 세션 쿼리가 지금처럼 다시 요청(재발급 흐름 유지)
 * 앱 화면은 쉘 안에서만 열려(`AppOnlyGate`) `ReactNativeWebView`가 있을 때만 보냄(개발 서버는 확인용으로 허용)
 */
export const buildEarlySessionScript = (allowOutsideShell: boolean) =>
  // 넣는 값은 모두 코드 안 상수(따옴표 없는 고정 경로·불리언)라 문자열 그대로 이어 붙임
  `(function(){try{if(!('ReactNativeWebView' in window)&&!${allowOutsideShell ? 'true' : 'false'})return;window.${EARLY_SESSION_KEY}=fetch('/api/${ONBOARDING_PATH}',{credentials:'same-origin',headers:{accept:'application/json'}}).then(function(r){return r.status===200?r.json():null}).catch(function(){return null})}catch(e){}})()`;

/** 레이아웃에 넣는 스크립트. 가짜 서버 빌드는 서비스 워커가 뜨기 전 요청이 실제 BFF로 새서 null */
export const EARLY_SESSION_SCRIPT =
  process.env.NEXT_PUBLIC_API_MOCKING === 'enabled'
    ? null
    : buildEarlySessionScript(process.env.NODE_ENV === 'development');

/**
 * 먼저 보낸 세션 확인 결과를 한 번만 꺼냄(두 번째부터·없으면 undefined). 다음 세션 확인은 지금처럼 새로 요청
 * 응답이 늦거나(5초) 쿼리가 취소되면 null로 끝내 기존 요청으로 넘어가게 함
 */
export const takeEarlySession = (signal?: AbortSignal): Promise<unknown> | undefined => {
  if (typeof window === 'undefined') return undefined;
  const pending = readField(window, EARLY_SESSION_KEY);
  if (!(pending instanceof Promise)) return undefined;
  Reflect.deleteProperty(window, EARLY_SESSION_KEY);
  // 이미 취소된 signal은 abort 이벤트가 다시 오지 않아 바로 끝냄
  if (signal?.aborted) return Promise.resolve(null);
  return new Promise((resolve) => {
    const done = (value: unknown) => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', giveUp);
      resolve(value);
    };
    const giveUp = () => done(null);
    const timer = setTimeout(giveUp, EARLY_WAIT_MS);
    signal?.addEventListener('abort', giveUp, { once: true });
    pending.then(done, giveUp);
  });
};
