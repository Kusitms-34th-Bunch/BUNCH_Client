import type { ReactNode } from 'react';
import { Toaster } from '@app/design-system';
import { OverlayProvider } from 'overlay-kit';
import { AppInstallGuide, AppOnlyGate } from '@/features/app-install-guide/components';
import { AppUpdateDialog } from '@/features/app-update/components';
import { AuthGate } from '@/features/auth/components/AuthGate';
import { INTRO_PATH, LOGIN_PATH } from '@/features/auth/constants/paths';
import { EARLY_SESSION_SCRIPT } from '@/features/auth/lib/earlySession';
import { PushOpenNavigator } from '@/features/bunch-home/components/notifications/PushOpenNavigator';
import { BUNCH_HOME_PATHS } from '@/features/bunch-home/constants/paths';
import { NativeTabBarVisibility } from '@/features/main-navigation/components/NativeTabBarVisibility';
import { NativeTabSync } from '@/features/main-navigation/components/NativeTabSync';
import { MAIN_TAB_PATHS } from '@/features/main-navigation/constants/tabs';
import { ONBOARDING_PATHS } from '@/features/onboarding/constants/paths';
import { AppFrame } from '@/shared/components/layout/AppFrame';
import { KeyboardViewport } from '@/shared/components/layout/KeyboardViewport';
import { COMMON_MESSAGES } from '@/shared/constants/messages';
import { QueryProvider } from '@/shared/providers/QueryProvider';
import { SignedImageRecovery } from '@/shared/query/SignedImageRecovery';
import { pretendardFontStyle } from '../fonts/pretendard';
import { AppTransitions } from './AppTransitions';
import { PendingToast } from './PendingToast';
import { RouteFocus } from './RouteFocus';
import { TabPendingSkeleton } from './TabPendingSkeleton';

// 일반 화면 틀(폭·Safe Area·높이) — 전체 화면 캔버스 화면은 이 group 밖에 배치
// AppOnlyGate: 이 group의 화면은 앱 쉘 안에서만 열고 브라우저에서는 앱 설치 안내(초대장 /invite는 group 밖이라 그대로 열림)
// Toaster: `toast()`가 띄우는 알림을 그리는 자리(앱에 한 번만 배치)
// OverlayProvider: `overlay.open()`으로 여는 모달·바텀시트를 그리는 자리(overlay-kit)
// QueryProvider: 서버 상태 캐시(TanStack Query). 모달 안 화면도 쓰도록 OverlayProvider 바깥에 배치
// NativeTabBarVisibility: iOS 쉘에서 탭 밖 화면을 여는 동안 시스템 탭 바 숨김(모든 화면에서 경로를 따라야 해 여기 배치)
//   로그인 전 화면(인트로·로그인)은 auth 소유라 여기서 넘김: 그 화면에 오면 탭 화면을 끝냄
// NativeTabSync: iOS 쉘 탭 WebView 사이에서 내 정보(지금 번치·프로필) 변화를 알리고 받아 다시 받음(Query 안이어야 함)
// PushOpenNavigator: iOS 쉘에서 푸시를 눌러 앱을 열면 알림 목록과 같은 화면으로(Query 안이어야 함)
// KeyboardViewport: 키보드가 떠 있는 동안 앱 틀을 보이는 높이로 줄이고 iOS가 올린 문서를 되돌림(헤더가 상태 바 뒤로 밀리지 않게)
// SignedImageRecovery: 만료된 서명 사진 주소로 이미지를 못 불러오면 그 주소를 가진 query를 다시 받음(Query 안이어야 함)
// RouteFocus: 다른 화면으로 이동하면 새 화면의 h1으로 초점(모든 화면 공통이라 여기 배치)
// AppUpdateDialog: 앱 쉘이 최소 버전보다 낮으면 닫을 수 없는 업데이트 모달(로그인 전 화면도 막아야 해 여기 배치)
// PendingToast: 화면 이동과 함께 예약한 토스트를 도착 화면의 전환·로딩이 끝난 뒤 띄움(모든 화면 공통이라 여기 배치)
// AuthGate: 서버가 알려 준 로그인·가입 상태로 화면 접근을 제어(Query 안이어야 함). 가입을 마친 사용자의 도착 경로는 다른 feature 소유라 여기서 조합
const DESTINATIONS = {
  bunchHome: BUNCH_HOME_PATHS.home,
  bunchStart: ONBOARDING_PATHS.start,
  inviteEntry: ONBOARDING_PATHS.joinBunchEnter,
};
// 로그인 확인 중에 스켈레톤을 그리는 탭 첫 화면(TabPendingSkeleton, #664)
const TAB_SKELETON_PATHS: readonly string[] = Object.values(MAIN_TAB_PATHS);
// 로그아웃·탈퇴·세션 만료 뒤 도착하는 로그인 전 화면
const SIGNED_OUT_PATHS = [INTRO_PATH, LOGIN_PATH];

export default function AppLayout({
  children,
  overlay,
}: {
  children: ReactNode;
  overlay: ReactNode;
}) {
  return (
    <QueryProvider>
      {/* 첫 문서에서 JS 번들보다 먼저 세션 확인을 시작(AuthGate가 기다리는 응답, #658). 문서를 받을 때 한 번만 실행 */}
      {EARLY_SESSION_SCRIPT ? (
        // 빌드 때 정해지는 고정 문자열(사용자 입력 없음)
        <script dangerouslySetInnerHTML={{ __html: EARLY_SESSION_SCRIPT }} />
      ) : null}
      <OverlayProvider>
        <style>{pretendardFontStyle}</style>
        <AppOnlyGate fallback={<AppInstallGuide />}>
          <AppFrame>
            <AuthGate
              destinations={DESTINATIONS}
              pendingSkeleton={{ paths: TAB_SKELETON_PATHS, element: <TabPendingSkeleton /> }}
            >
              {/* 사진 상세처럼 위에 겹쳐 띄운 화면(overlay)이 있는 동안 뒤 화면은 inert(data-overlay-under) */}
              <div data-overlay-under="" className="contents">
                <AppTransitions>{children}</AppTransitions>
              </div>
              {overlay}
            </AuthGate>
          </AppFrame>
        </AppOnlyGate>
        <NativeTabBarVisibility exitPaths={SIGNED_OUT_PATHS} />
        <NativeTabSync />
        <PushOpenNavigator />
        <KeyboardViewport />
        <SignedImageRecovery />
        <RouteFocus />
        <PendingToast />
        <AppUpdateDialog />
        <Toaster ignoreRepeatsOf={[COMMON_MESSAGES.temporaryFailure]} />
      </OverlayProvider>
    </QueryProvider>
  );
}
