/**
 * 이 브라우저가 iPhone·iPad인지(App Store 앱을 설치할 수 있는 기기). 브라우저에서만 읽음(서버 렌더는 호출부가 정함)
 * iPadOS Safari는 기본으로 Mac처럼 알려서(`Macintosh`) 터치 지점 수로 구분
 */
export const isIosDevice = () => {
  if (typeof navigator === 'undefined') return false;
  const { userAgent, maxTouchPoints } = navigator;
  return /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
};

/** 쉘 WebView 표시(`<html data-native-shell>`). 진입 화면이 hydration 전에 이 표시로 자신을 숨김 */
export const NATIVE_SHELL_ATTRIBUTE = 'data-native-shell';

/**
 * 문서를 읽는 중 쉘 WebView인지 표시하는 인라인 스크립트. react-native-webview가 문서 시작 때 `ReactNativeWebView`를 넣어 첫 페인트 전에 판별됨
 * 판별 기준은 `isNativeShell`과 같음
 */
export const MARK_NATIVE_SHELL_SCRIPT = `if('ReactNativeWebView' in window)document.documentElement.setAttribute('${NATIVE_SHELL_ATTRIBUTE}','')`;

/** 카카오톡 인앱 브라우저인지(User-Agent에 `KAKAOTALK`). 이 안에서는 유니버셜 링크가 앱을 열지 않을 수 있음 */
export const isKakaoTalkInApp = () =>
  typeof navigator !== 'undefined' && /KAKAOTALK/i.test(navigator.userAgent);
