import { appBridge, isHandedOffToNativeTabs, isNativeShell, nativeShellTab } from './client';

let appReadySent = false;
/**
 * 앱 쉘에 첫 화면 준비를 한 번만 알림(쉘은 이 신호로 스플래시를 걷음, 이전 앱이라 메서드가 없어도 무시)
 * 보이는 WebView만 보냄: 뒤에서 미리 그려지는 탭·탭 화면으로 넘긴 첫 화면이 먼저 걷지 않게. 보냈으면 true
 */
export const notifyAppReady = () => {
  if (appReadySent) return true;
  if (!isNativeShell() || isHandedOffToNativeTabs()) return false;
  if (document.visibilityState !== 'visible') return false;
  appReadySent = true;
  // 쉘이 숨은 탭 미리 그리기·탭 전환에서 이 WebView가 다 그렸는지 읽는 표시(#608)
  document.documentElement.setAttribute('data-app-ready', '');
  // 보낸 WebView를 알려 쉘이 화면에 보이는 WebView의 신호로만 화면 전환 덮개를 걷게 함(#611)
  void appBridge.appReady(nativeShellTab()).catch(() => {});
  return true;
};

type Listener = () => void;
// 앱 시작 때 업데이트 확인 상태(#637). 확인하는 쪽(AppUpdateDialog)이 없으면 기다리지 않음
let updateCheck: 'none' | 'checking' | 'done' = 'none';
const listeners = new Set<Listener>();

/**
 * 첫 화면이 준비돼도 업데이트 확인이 끝날 때까지 스플래시를 걷지 않게 하는 표시
 * 업데이트가 필요한 앱이 인트로 같은 화면을 먼저 보지 않고, 스플래시가 걷히면 업데이트 안내만 보이게 함
 */
export const updateCheckGate = {
  /** 확인을 시작함(확인하는 컴포넌트가 처음 그려질 때 한 번) */
  begin: () => {
    if (updateCheck === 'none') updateCheck = 'checking';
  },
  /** 확인이 끝남(결과·실패·대기 상한) */
  done: () => {
    if (updateCheck === 'done') return;
    updateCheck = 'done';
    listeners.forEach((listener) => listener());
  },
  /** 첫 화면 준비 신호를 보내도 되는지 */
  passed: () => updateCheck !== 'checking',
  subscribe: (listener: Listener) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
