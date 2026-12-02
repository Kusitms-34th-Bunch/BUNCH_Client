'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { appBridge, hasNativeMethod, isNativeShell, nativeShellTab } from '@/shared/bridge/client';
import { useModalOpen } from '@/shared/hooks/overlay/useModalOpen';
import { afterBottomUncovered } from '@/shared/lib/nativeBottomCover';
import { MAIN_TAB_PATHS, NATIVE_TAB_ITEMS } from '../constants/tabs';

// 판정 기준은 (main) route group이 아니라 탭 경로 4개와 정확히 같은지. (main) 안에 하위 경로를 추가하면 함께 수정
const tabPaths: readonly string[] = Object.values(MAIN_TAB_PATHS);

// 선택 모드처럼 탭 이동을 막는 화면(HideMainTabBar)도 웹 막대와 같이 숨김
const HIDE_TAB_BAR_SELECTOR = '[data-hide-main-tab-bar]';
// 쉘이 넘기는 아래 Safe Area(탭 화면은 탭 바 높이 포함)와, 시트로 탭 바를 숨긴 동안 (main) 레이아웃이 대신 쓰는 값
const NATIVE_BOTTOM = '--native-safe-area-bottom';
const HELD_BOTTOM = '--native-tab-bar-held-bottom';
// 쉘이 값을 돌려주지 않을 때 놓기까지 기다리는 최대 시간(다시 보이기는 시트가 비켜난 뒤 최대 1초라 그보다 길게)
const HOLD_RELEASE_MS = 2000;

/**
 * 탭 바를 숨기는 동안 아래 Safe Area를 숨기기 전 값으로 붙잡음(시트·대화상자·선택 모드, 탭 밖 화면에 가 있는 동안)
 * 시트: 쉘이 탭 바 높이를 빼면 본문이 늘어 가운데 내용(빈 상태)이 내려가고, 닫으면 다시 올라가는 흔들림 방지
 * 탭 밖 화면: 돌아온 탭 화면이 탭 바 없는 여백으로 스크롤을 복원해 맨 아래 위치가 잘렸다 올라가는 것 방지. 값이 돌아온 뒤 놓음
 */
function useHoldBottomWhileHidden(hold: boolean) {
  // 놓기를 기다리는 중이면 그 값과 취소 함수(바로 다시 열면 이미 줄어든 값이 아니라 붙잡던 값을 이어 씀)
  const pending = useRef<{ held: string; cancel: () => void } | null>(null);
  useEffect(() => {
    if (!hold) return;
    const style = document.documentElement.style;
    const held = pending.current?.held ?? style.getPropertyValue(NATIVE_BOTTOM);
    if (!held) return;
    pending.current?.cancel();
    pending.current = null;
    style.setProperty(HELD_BOTTOM, held);
    return () => {
      // 쉘 값이 붙잡은 값 이상이면 놓음(열 때 이미 줄어든 값을 붙잡았어도 탭 바가 돌아오면 바로 풀리게)
      const restored = () =>
        Number.parseFloat(style.getPropertyValue(NATIVE_BOTTOM)) >= Number.parseFloat(held);
      if (restored()) {
        style.removeProperty(HELD_BOTTOM);
        return;
      }
      const release = () => {
        observer.disconnect();
        window.clearTimeout(timer);
        style.removeProperty(HELD_BOTTOM);
        pending.current = null;
      };
      // 쉘이 값을 다시 넣을 때(문서 style 변경)까지 유지
      const observer = new MutationObserver(() => {
        if (restored()) release();
      });
      const timer = window.setTimeout(release, HOLD_RELEASE_MS);
      observer.observe(document.documentElement, { attributeFilter: ['style'] });
      pending.current = {
        held,
        cancel: () => {
          observer.disconnect();
          window.clearTimeout(timer);
        },
      };
    };
  }, [hold]);
}

/**
 * iOS 쉘의 시스템 탭 바 표시 상태를 현재 경로에 맞춤(결정 기록 012). 탭 화면이면 표시, 탭 밖(상세·온보딩)이거나 시트·대화상자가 열려 있으면 숨김
 * 탭 WebView는 자기 탭 값으로 보내 쉘이 선택된 탭의 값만 적용함. 이전 쉘에서는 화면에 보이는 WebView만 보내고 다시 보이면 다시 보냄
 * 경로마다 지금 값을 보내 직접 진입·새로고침에도 맞음. 브라우저·안드로이드·탭 화면이 아니면 쉘이 무시
 * `exitPaths`(로그인 전 화면)에 오면 탭 화면을 끝내고 첫 화면의 WebView 하나로 돌아감(`hidden: true`)
 * 로그아웃·탈퇴 뒤 로그인부터 온보딩까지 탭 WebView 안에서 이어지면, 온보딩을 마치고 탭 경로로 가도 쉘이 그 탭을 고르지 않음
 */
export function NativeTabBarVisibility({ exitPaths = [] }: { exitPaths?: readonly string[] }) {
  const pathname = usePathname();
  const modalOpen = useModalOpen(HIDE_TAB_BAR_SELECTOR);
  const exiting = exitPaths.includes(pathname);
  // 탭 밖 화면은 이 값을 쓰지 않아(탭 화면 (main) 레이아웃만 씀) 머무는 동안 붙잡아도 그 화면에는 영향 없음
  useHoldBottomWhileHidden(
    isNativeShell() && !exiting && (!tabPaths.includes(pathname) || modalOpen),
  );

  useEffect(() => {
    if (!isNativeShell() || !exiting) return;
    // 요청에 보낸 WebView 구분이 없어 화면에 보이는 WebView만 보냄: 뒤의 탭 WebView가 로그인 전 화면에 와도 보던 탭 화면을 닫지 않고,
    // 그 탭이 보이게 되면 그때 보냄(탭 바 표시와 같은 방식)
    // 탭 화면이 아니면(첫 화면 WebView) 쉘이 그대로 둠. 선택 탭은 쉘이 쓰지 않지만 요청 형식상 넣음
    const send = () => {
      if (document.visibilityState !== 'visible') return;
      void appBridge
        .setNativeTabBar({ items: NATIVE_TAB_ITEMS, selectedId: 'feed', hidden: true })
        .catch(() => {});
    };
    send();
    document.addEventListener('visibilitychange', send);
    return () => document.removeEventListener('visibilitychange', send);
  }, [exiting]);

  useEffect(() => {
    if (!isNativeShell() || exiting) return;
    const visible = tabPaths.includes(pathname) && !modalOpen;
    // 탭 WebView는 자기 탭 ID와 함께 늘 보냄(쉘이 탭마다 저장하고 선택된 탭의 값만 적용, #481)
    // 첫 화면 WebView·이 메서드가 없는 이전 쉘은 화면에 보이는 WebView만 보냄
    const tab = nativeShellTab();
    const perTab = tab !== null && hasNativeMethod('setNativeTabBarVisibleFor');
    const send = () => {
      if (perTab) {
        void appBridge.setNativeTabBarVisibleFor({ tab, visible }).catch(() => {});
        return;
      }
      if (document.visibilityState !== 'visible') return;
      void appBridge.setNativeTabBarVisible(visible).catch(() => {});
    };
    // 다시 보일 때는 탭 바 자리를 덮던 시트·나가는 화면·닫히는 바텀시트가 비켜난 뒤에(최대 1초)
    // 숨길 때와 보이지 않는 WebView(프레임이 멈춤)는 바로
    let cancel = () => {};
    if (visible && document.visibilityState === 'visible') cancel = afterBottomUncovered(send);
    else send();
    if (perTab) return cancel;
    document.addEventListener('visibilitychange', send);
    return () => {
      cancel();
      document.removeEventListener('visibilitychange', send);
    };
  }, [pathname, modalOpen, exiting]);

  return null;
}
