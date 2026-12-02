'use client';

import { usePathname } from 'next/navigation';
import { useSyncExternalStore } from 'react';
import { BunchHomeSkeleton } from '@/features/bunch-home/components';
import { BUNCH_HOME_PATHS } from '@/features/bunch-home/constants/paths';
import { FeedTabSkeleton } from '@/features/feed/components';
import { MAIN_TAB_PATHS } from '@/features/main-navigation/constants/tabs';
import { MyTabSkeleton } from '@/features/my/components';
import { PhotoBoxSkeleton } from '@/features/photo-box/components';
import { isNativeShell } from '@/shared/bridge/client';
import { MAIN_TAB_LAYOUT_CLASS } from './mainTabLayoutClass';

/**
 * 탭 첫 화면을 처음 열 때 로그인 확인을 기다리는 동안 그 탭의 스켈레톤(데이터 없는 고정 모양, #664)
 * iOS 쉘은 이 표식이 생기면 처음 누른 탭을 바로 바꿈(로그인 확인을 기다리지 않음). 기능끼리 import하지 않게 route 쪽에서 고름
 */
export function TabPendingSkeleton() {
  const pathname = usePathname();
  const inShell = useSyncExternalStore(subscribeNothing, shellKind, () => null);
  const skeleton = skeletonOf(pathname);
  if (!skeleton) return null;
  // 탭 화면과 같은 여백 변수 안에 그리고 실제 막대와 같은 표식을 둠(AppFrame 아래 빈 칸·본문 아래 여백이 실제 화면과 같게)
  // iOS 쉘은 시스템 탭 바, 그 밖(안드로이드 쉘·브라우저)은 웹 막대(MainTabBar). 서버 렌더는 쉘 종류를 몰라 표식 없음(MainTabBar와 같음)
  return (
    <div className={MAIN_TAB_LAYOUT_CLASS}>
      <div className="flex min-h-0 flex-1 flex-col">{skeleton}</div>
      {inShell === 'ios' ? <span hidden data-native-tab-bar="" /> : null}
      {inShell === 'other' ? <span hidden data-main-tab-bar="" /> : null}
    </div>
  );
}

const subscribeNothing = () => () => {};
// iPadOS는 데스크톱 UA라 터치 가능한 Mac도 iOS로 봄
const shellKind = () => {
  if (!isNativeShell()) return 'other';
  const { userAgent, maxTouchPoints } = navigator;
  return /iP(hone|ad|od)/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)
    ? 'ios'
    : 'other';
};

function skeletonOf(pathname: string) {
  switch (pathname) {
    case MAIN_TAB_PATHS.feed:
      return (
        <FeedTabSkeleton
          notificationsHref={BUNCH_HOME_PATHS.notifications}
          bunchHomeHref={BUNCH_HOME_PATHS.home}
        />
      );
    case MAIN_TAB_PATHS.photos:
      return <PhotoBoxSkeleton />;
    case MAIN_TAB_PATHS.bunch:
      return <BunchHomeSkeleton />;
    case MAIN_TAB_PATHS.my:
      return <MyTabSkeleton />;
    default:
      return null;
  }
}
