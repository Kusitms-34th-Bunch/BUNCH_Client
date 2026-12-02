/**
 * 지금 화면(`PageShell`의 `main`)을 맨 위로(탭 다시 누르기·피드 로고). 전환 중 나가는 화면(inert)은 건너뜀
 * 브라우저 기본 smooth: JS로 프레임마다 옮기면 WebKit 60Hz 갱신이라 120Hz 기기에서 끊겨 보였음(#686 실기기 비교)
 */
export function scrollPageToTop() {
  const main = [...document.querySelectorAll('main')].findLast((el) => !el.closest('[inert]'));
  if (!main) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  main.scrollTo({ top: 0, behavior: reduce ? 'instant' : 'smooth' });
}
