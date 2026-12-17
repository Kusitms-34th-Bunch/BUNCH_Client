import type { ReactNode } from 'react';

type AppFrameProps = {
  children: ReactNode;
};

// className이 한 줄 상한(3000자, check-suspicious)을 넘지 않게 역할별로 나눔
// 화면 표식별 배경(나가는 화면의 표식은 무시)
const FRAME_BACKGROUND =
  'has-[[data-app-background=brand-subtle-1]:not([data-page-leaving],[data-page-leaving]_*)]:bg-surface-brand-subtle-1 has-[[data-app-background=brand]:not([data-page-leaving],[data-page-leaving]_*)]:bg-primitive-gray-800 has-[[data-app-background=secondary]:not([data-page-leaving],[data-page-leaving]_*)]:bg-surface-secondary has-[[data-app-background=orange-50]:not([data-page-leaving],[data-page-leaving]_*)]:bg-primitive-orange-50 has-[[data-app-background=pink-50]:not([data-page-leaving],[data-page-leaving]_*)]:bg-primitive-pink-50 has-[[data-app-background=green-50]:not([data-page-leaving],[data-page-leaving]_*)]:bg-primitive-green-50 bg-surface-primary group/app-frame';
// 쉘 로그인 영상: 바탕을 걷고 영상 위 겹침(::before). 겹침 배경은 이때만(평소에 두면 axe가 모든 글자 대비를 판정 못 함)
const FRAME_LOGIN_VIDEO =
  'has-[[data-app-background=login-video]:not([data-page-leaving],[data-page-leaving]_*)]:before:from-primitive-black-alpha-40 has-[[data-app-background=login-video]:not([data-page-leaving],[data-page-leaving]_*)]:before:to-primitive-black-alpha-60 relative before:pointer-events-none before:absolute before:inset-0 has-[[data-app-background=login-video]:not([data-page-leaving],[data-page-leaving]_*)]:before:bg-linear-to-b has-[[data-app-background=login-video]:not([data-page-leaving],[data-page-leaving]_*)]:before:from-50% has-[[data-app-background=login-video]:not([data-page-leaving],[data-page-leaving]_*)]:before:to-61% before:opacity-0 has-[[data-app-background=login-video]:not([data-page-leaving],[data-page-leaving]_*)]:bg-transparent has-[[data-app-background=login-video]:not([data-page-leaving],[data-page-leaving]_*)]:before:opacity-100';
// 쉘 로그인 영상이 나오기 전 첫 프레임(features/auth `LOGIN_BACKGROUND_POSTER`와 같은 파일, 바꾸면 함께). 겹침(::before) 아래 화면 전체에 깔림
// 사진을 받기 전에는 아래 층의 어두운 바탕(gray-900, 쉘 바탕과 같은 색). 바탕색은 login-video의 투명과 겹쳐 이미지 층으로 둠
const FRAME_LOGIN_POSTER =
  'has-[[data-login-poster]:not([data-page-leaving],[data-page-leaving]_*)]:bg-[url(/videos/login-poster.jpg),linear-gradient(var(--color-primitive-gray-900),var(--color-primitive-gray-900))] has-[[data-login-poster]:not([data-page-leaving],[data-page-leaving]_*)]:bg-cover has-[[data-login-poster]:not([data-page-leaving],[data-page-leaving]_*)]:bg-center';
// 폭·높이·Safe Area 여백, 키보드·탭·화면 끝까지 그리는 화면의 아래 여백
const FRAME_LAYOUT =
  '[[data-keyboard-open]_&:has([data-keyboard-dock]:not([data-page-leaving],[data-page-leaving]_*))>[data-safe-area-bottom]]:h-s3! [[data-keyboard-open]_&>[data-safe-area-bottom]]:h-padding-p8 mx-auto flex h-(--keyboard-viewport-height,100dvh) w-full max-w-(--app-max-width) flex-col pt-(--safe-area-top) pr-(--safe-area-right) pl-(--safe-area-left) [&:has([data-bottom-bleed]:not([data-page-leaving],[data-bottom-bleed=settled]))>[data-safe-area-bottom]]:h-0 [&:has([data-bottom-bleed=settled]):not(:has([data-page-leaving]))>[data-safe-area-bottom]]:h-0 [&:has([data-native-tab-bar],[data-main-tab-bar])>[data-safe-area-bottom]]:h-0';
// 배경·겹침 전환 시간·곡선
const FRAME_MOTION =
  'motion-safe:transition-colors motion-safe:duration-150 motion-safe:ease-out motion-safe:before:transition-opacity motion-safe:before:duration-0 motion-safe:before:ease-out motion-safe:has-data-main-tab-bar:duration-80 motion-safe:has-data-main-tab-bar:ease-linear motion-safe:has-data-sheet-arrived:duration-0! motion-safe:has-data-sheet-moving:duration-300! motion-safe:has-data-sheet-moving:ease-in-out! motion-safe:has-data-[app-background=login-video]:duration-0! motion-safe:has-[[data-app-background=brand]:not([data-page-leaving],[data-page-leaving]_*)]:delay-200 motion-safe:has-[[data-app-background=brand]:not([data-page-leaving],[data-page-leaving]_*)]:duration-550 motion-safe:has-[[data-app-background=brand]:not([data-page-leaving],[data-page-leaving]_*)]:ease-in-out motion-safe:has-[[data-brand-leaving]:not([data-page-leaving],[data-page-leaving]_*)]:duration-350 motion-safe:has-[[data-brand-leaving]:not([data-page-leaving],[data-page-leaving]_*)]:ease-[cubic-bezier(0.45,0,0.55,1)]';

/**
 * 일반 화면의 바깥 틀: 폭·중앙 정렬·화면 높이·Safe Area(상하좌우)
 * Safe Area 여백은 여기서만 적용(하위에서 다시 더하면 이중 적용)
 * 배경: 나가는 화면(data-page-leaving)의 표식은 무시하고 화면이 바뀔 때 상태 바·홈 인디케이터 영역도 함께 전환(결정 기록 017)
 * 기본 150ms ease-out(번치 추가 디졸브), 웹 탭 막대가 있으면 탭 크로스페이드와 같은 80ms 등속
 * Next가 새 화면을 그리는 순간 이전 화면이 잠깐 빠져 배경이 먼저 바뀌므로 전환이 시작되기 전부터 transition을 걸어 둠
 * 로그인 영상(login-video)은 iOS 쉘이 WebView 뒤에 깐 영상이 비치게 바탕을 걷고 영상 위 겹침(::before, LoginEntry 웹 영상 겹침과 같은 값, 함께 바꿈)을 그림
 * 쉘에 물어보는 동안과 영상 첫 프레임이 나오기 전에는 화면이 표식(data-login-poster)을 두어 첫 프레임 사진을 바탕에 깖(쉘 바탕 검정이 비치지 않게, #732)
 * 들어올 때도 떠날 때도 바로 바꿈. 영상·겹침을 화면 전체에 먼저 깔고 본문만 디졸브(띠가 본문을 뒤따라 어두워지는 느낌 방지)
 * 떠날 때 바로 바꾸는 이유: 겹침만 먼저 빠지고 바탕이 서서히 바뀌는 동안 영상이 밝게 비치지 않게
 * 겹침을 화면 안이 아닌 여기서 그리는 이유: 전환 중 흐려지는 화면 안의 고정 요소를 WebKit이 화면 틀 크기로 잘라 위아래 Safe Area가 늦게 어두워짐(#605)
 * 브랜드(인트로 브랜드 장면)는 배경이 차오르는 시점에 맞춰 200ms 뒤 550ms ease-in-out, 흐려지며 가이드로 넘어갈 때(data-brand-leaving) 350ms
 * sheet 전환 중(data-sheet-moving)에는 시트가 위에 닿는 시점에 맞춰 300ms ease-in-out으로 천천히 변경, 시트가 도착하면(data-sheet-arrived) 바로
 * 아래 Safe Area(쉘에서는 시스템 탭 바 높이 포함)는 따로 그려 화면이 data-app-background-bottom으로 위와 다른 색을 줄 수 있음
 * 탭 화면(웹 data-main-tab-bar·iOS 시스템 data-native-tab-bar)은 높이 0으로 본문을 화면 끝까지 펼침. 탭 막대를 숨긴 선택 모드도 같음(여백은 (main) 레이아웃·막대가 직접 둠)
 * 키보드가 올라오면 아래 영역은 버튼과 키보드 사이 여백 16px, 키보드에 붙는 댓글 입력창(화면 안의 data-keyboard-dock)은 6px(#568)
 * 여백·높이는 한 번에 바뀌고, 움직임은 KeyboardViewport가 아래 영역에 준 transform이 맡음(#605)
 * 키보드가 떠 있는 동안 높이는 보이는 높이(--keyboard-viewport-height, KeyboardViewport), 그 밖은 100dvh
 * 사진 보기처럼 화면 끝까지 그리는 화면(data-bottom-bleed)도 높이 0. 쉘이 탭 바를 숨기며 아래 여백을 바꿔도 본문 높이가 그대로라 가운데 사진이 밀리지 않음
 * 값이 settled면 화면 전환이 끝난 뒤에만 높이 0. 나가는 화면의 높이가 전환 첫 프레임에 바뀌지 않아 아래 입력창이 튀지 않음(#796)
 */
export function AppFrame({ children }: AppFrameProps) {
  return (
    <div
      data-app-frame
      className={`${FRAME_BACKGROUND} ${FRAME_LOGIN_VIDEO} ${FRAME_LOGIN_POSTER} ${FRAME_LAYOUT} ${FRAME_MOTION}`}
    >
      {children}
      <div
        aria-hidden="true"
        data-safe-area-bottom=""
        className="group-has-[[data-app-background-bottom=primary]:not([data-page-leaving],[data-page-leaving]_*)]/app-frame:bg-surface-primary h-(--safe-area-bottom) shrink-0 motion-safe:transition-colors motion-safe:duration-150 motion-safe:ease-out motion-safe:group-has-data-sheet-arrived/app-frame:duration-0"
      />
    </div>
  );
}
