import type { AppBridge, AppBridgeMethods, AppPostMessageSchema, ShareParams } from '@app/bridge';
import { linkBridge } from '@webview-bridge/web';
import { toastAfterNavigation } from '@/shared/lib/navigation/toastAfterNavigation';

/** 일반 브라우저용 폴백 제공, 메서드 추가 시 packages/bridge 계약과 함께 갱신 필요 */
export const appBridge = linkBridge<AppBridge, AppPostMessageSchema>({
  initialBridge: {
    share: async ({ url, title }: ShareParams) => {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share(title ? { url, title } : { url });
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(url);
      }
    },
    // 브라우저는 `navigator.clipboard`(보안 컨텍스트 필요)로 대체. 쉘에서는 쉘이 이 메서드를 구현
    copyToClipboard: async (text: string) => {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        return false;
      }
    },
    readClipboard: async () => {
      try {
        return (await navigator.clipboard.readText()).trim() || null;
      } catch {
        return null;
      }
    },
    // 브라우저에는 시스템 권한 팝업 없음. 호출부에서 먼저 isNativeShell()로 확인 필요
    requestPermission: () => Promise.resolve('undetermined'),
    // 브라우저에는 시스템 권한이 없어 읽을 상태도 없음. 호출부에서 먼저 isNativeShell()로 확인 필요
    getPermissionStatus: () => Promise.resolve('undetermined'),
    // 브라우저에는 푸시 토큰이 없음(서버 푸시 기기 등록은 iOS 쉘만). 호출부에서 먼저 isNativeShell()로 확인 필요
    getPushDeviceRegistration: () => Promise.resolve(null),
    getPushInstallationId: () => Promise.resolve(null),
    // 브라우저에는 소셜 로그인 SDK 없음. 쉘에서만 로그인할 수 있어 호출부가 실패로 처리
    socialLogin: () => Promise.reject(new Error('네이티브 쉘에서만 소셜 로그인을 할 수 있어요.')),
    // 브라우저에는 Apple 로그인 창 없음. 탈퇴 전 재인증은 쉘에서만 가능해 호출부가 실패로 처리
    authorizeApple: () => Promise.reject(new Error('네이티브 쉘에서만 Apple 인증을 할 수 있어요.')),
    // 브라우저에서는 웹 탭 막대 사용
    setNativeTabBar: () => Promise.resolve(false),
    // 브라우저·이전 쉘은 탭별 표시를 모름(부르는 쪽이 hasNativeMethod로 확인)
    setNativeTabBarVisibleFor: () => Promise.resolve(false),
    // 브라우저에는 햅틱 없음
    tabSelectionHaptic: () => Promise.resolve(),
    // 브라우저·이전 쉘에는 끌기 햅틱 없음
    dragStartHaptic: () => Promise.resolve(),
    // 브라우저에는 시스템 탭 바 없음
    setNativeTabBarVisible: () => Promise.resolve(false),
    // 브라우저·이 메서드가 없는 이전 쉘은 웹 플로팅 버튼 사용
    setNativeFloatingButton: () => Promise.resolve(false),
    // 브라우저·이전 쉘은 웹 토스트(부르는 쪽이 hasNativeMethod로 확인)
    showNativeToast: () => Promise.resolve(false),
    hideNativeToast: () => Promise.resolve(false),
    // 브라우저·이전 쉘은 탭 전환이 없어 부르는 쪽이 주소 이동
    selectNativeTab: () => Promise.resolve(false),
    // 브라우저는 탭 WebView가 하나라 알릴 다른 탭 없음
    notifyNativeTabs: () => Promise.resolve(false),
    // 브라우저에는 앱 스플래시 없음
    appReady: () => Promise.resolve(),
    // 브라우저·이전 쉘에는 햅틱 없음
    feedbackHaptic: () => Promise.resolve(),
    // 브라우저는 웹 영상으로 로그인 배경을 그림
    setNativeLoginBackground: () => Promise.resolve(false),
    // 브라우저에는 푸시로 여는 일이 없음
    takeOpenedPush: () => Promise.resolve(null),
    // 브라우저·이전 쉘은 웹 안에서 전환 모션(부르는 쪽이 hasNativeMethod로 확인)
    beginScreenSwitch: () => Promise.resolve(false),
    finishScreenSwitch: () => Promise.resolve(),
    cancelScreenSwitch: () => Promise.resolve(),
    // 브라우저·이전 쉘은 덮지 않고 그대로 이동(부르는 쪽이 hasNativeMethod로 확인)
    beginContextSwitch: () => Promise.resolve(false),
  },
});

/** iOS 쉘 탭 화면의 WebView면 쉘이 sessionStorage에 넣어 준 그 탭 ID, 아니면 null */
export const nativeShellTab = (): string | null => {
  try {
    return sessionStorage.getItem('bunch-shell-tab');
  } catch {
    return null;
  }
};

let handedOffToNativeTabs = false;

/**
 * 첫 화면 WebView가 iOS 탭 화면을 시작함(곧 버려지는 WebView라 앱 스플래시는 탭 WebView가 닫음)
 * 탭 WebView가 자기 탭 ID(sessionStorage)를 못 읽으면 첫 화면으로 잘못 보고 쉘의 10초 안전장치까지 스플래시가 남음
 */
export const markHandedOffToNativeTabs = () => {
  if (nativeShellTab() === null) handedOffToNativeTabs = true;
};

/** 이 문서가 탭 화면을 시작하고 버려질 첫 화면 WebView인지 */
export const isHandedOffToNativeTabs = () => handedOffToNativeTabs;

/** initialBridge 지원 여부와 별개로 실제 네이티브 호스트 확인 */
export const isNativeShell = () => typeof window !== 'undefined' && 'ReactNativeWebView' in window;

// 쉘이 실제로 구현한 메서드 확인용. initialBridge가 없어 폴백 이름을 「있음」으로 세지 않음
const nativeMethods = linkBridge<AppBridge, AppPostMessageSchema>({});

/**
 * 앱 쉘이 이 메서드를 실제로 구현했는지(이전 쉘 빌드에는 없을 수 있음)
 * `appBridge.isNativeMethodAvailable`은 initialBridge 폴백 이름까지 있다고 답해 쓰지 않음(@webview-bridge/web 1.8.0)
 */
export const hasNativeMethod = (method: keyof AppBridgeMethods) =>
  isNativeShell() && nativeMethods.isNativeMethodAvailable(method);

/**
 * 화면 맥락이 바뀌는 이동 직전에 iOS 쉘이 지금 화면을 덮게 함(#611): 로그아웃·탈퇴(탭 화면 → 로그인), 흐름을 마치고 탭 화면으로(첫 화면 → 탭 화면)
 * 쉘은 첫 화면 ↔ 탭 화면을 바꾼 뒤 보이는 WebView가 다 그리면 페이드로 걷음. 덮지 못하면(이전 쉘·동작 줄이기·브라우저) 그대로 이동
 */
export const coverContextSwitch = async (): Promise<void> => {
  if (!hasNativeMethod('beginContextSwitch')) return;
  await appBridge.beginContextSwitch(nativeShellTab()).catch(() => false);
};

// iOS 쉘의 탭 화면 ID(쉘 `src/tabs/tabs.ts`의 TAB_IDS와 같은 값). 탭 첫 화면 경로는 `/${id}`
const SHELL_TAB_IDS = ['feed', 'photos', 'bunch', 'my'] as const;

// 다른 탭 첫 화면에 쿼리가 붙은 이동(`/bunch?tab=drafts`)을 그 탭 WebView에 넘기는 자리. 탭 WebView들이 같은 저장소를 씀
const PENDING_TAB_PATH_KEY = 'bunch:pending-tab-path';
// 전환 직후 그 탭이 보이면 바로 꺼내므로 짧게. 지난 값이 나중에 탭을 열 때 이동시키지 않게
const PENDING_TAB_PATH_TTL_MS = 10_000;

/** 탭 첫 화면이면 그 탭 ID(`/bunch`, `/bunch?…`). 하위 화면(`/bunch/members`)은 지금 탭에서 여는 화면이라 null */
const tabRootOf = (href: string) =>
  SHELL_TAB_IDS.find((tab) => href === `/${tab}` || href.startsWith(`/${tab}?`)) ?? null;

/**
 * 다른 탭의 첫 화면(`/bunch` 등)으로 갈 때 iOS 쉘이면 그 탭으로 전환(탭마다 WebView라 주소 이동은 지금 탭 화면을 바꿈)
 * 쿼리가 붙었으면(`?tab=drafts`) 전환한 탭이 그 주소로 이동하게 넘김(`takePendingTabPath`, 받는 쪽은 `NativeTabSync`)
 * 전환했으면 true. 쉘이 아니거나 지금 탭이거나 전환하지 못하면 false라 부르는 쪽이 주소 이동
 */
export const selectShellTabFor = async (href: string): Promise<boolean> => {
  const id = tabRootOf(href);
  // 보이지 않는 탭의 요청은 보내지 않음(사용자가 보던 탭이 바뀌지 않게)
  if (!id || !isNativeShell() || nativeShellTab() === id) return false;
  if (document.visibilityState !== 'visible') return false;
  const handOff = href !== `/${id}`;
  if (handOff) writePendingTabPath({ tab: id, href, savedAt: Date.now() });
  const selected = await appBridge.selectNativeTab(id).catch(() => false);
  if (!selected && handOff) clearPendingTabPath();
  return selected;
};

type PendingTabPath = { tab: string; href: string; savedAt: number };

const writePendingTabPath = (value: PendingTabPath) => {
  try {
    localStorage.setItem(PENDING_TAB_PATH_KEY, JSON.stringify(value));
  } catch {
    // 저장하지 못하면 탭 전환만 됨(그 탭이 보던 화면)
  }
};

const clearPendingTabPath = () => {
  try {
    localStorage.removeItem(PENDING_TAB_PATH_KEY);
  } catch {
    // 지우지 못해도 TTL이 지나면 쓰지 않음
  }
};

/**
 * 이 탭 WebView로 넘겨진 이동 주소를 한 번 꺼냄(없거나 다른 탭 것·지난 것이면 null)
 * 이 탭의 첫 화면 주소(`/${tab}?…`)만 받음(저장소 값이라 다른 주소로 보내지 않게)
 */
export const takePendingTabPath = (): string | null => {
  const tab = nativeShellTab();
  if (!tab) return null;
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(PENDING_TAB_PATH_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    clearPendingTabPath();
    return null;
  }
  if (
    typeof value !== 'object' ||
    value === null ||
    !('tab' in value) ||
    !('href' in value) ||
    !('savedAt' in value) ||
    typeof value.href !== 'string' ||
    typeof value.savedAt !== 'number'
  ) {
    clearPendingTabPath();
    return null;
  }
  // 지난 값은 어느 탭이 읽든 지움. 다른 탭에 넘긴 값은 그 탭이 꺼내게 둠
  if (Date.now() - value.savedAt > PENDING_TAB_PATH_TTL_MS) {
    clearPendingTabPath();
    return null;
  }
  if (value.tab !== tab) return null;
  clearPendingTabPath();
  return tabRootOf(value.href) === tab ? value.href : null;
};

/** 탭 첫 화면으로 가는 이동: iOS 쉘에서 다른 탭이면 그 탭으로 전환, 아니면 `push`로 주소 이동 */
export const openTabPath = (href: string, push: (_href: string) => void) =>
  void selectShellTabFor(href).then((selected) => {
    if (!selected) push(href);
  });

/**
 * 흐름(번치 만들기·참여)을 마치고 탭 첫 화면으로 가는 이동(`replace`)
 * iOS 쉘에서 다른 탭이면 그 탭으로 전환하고, 이 WebView는 자기 탭 첫 화면으로 되돌림(탭 바와 화면이 어긋나거나 흐름 화면이 남지 않게)
 */
export const replaceTabPath = (
  href: string,
  replace: (_href: string) => void,
  { toast }: { toast?: string | undefined } = {},
) => {
  const move = () =>
    // 안내를 띄울 쉘 토스트가 없는 이전 쉘은 전환하지 않음(가려질 WebView에 안내가 떠 보이지 않으므로)
    (toast && !hasNativeMethod('showNativeToast')
      ? Promise.resolve(false)
      : selectShellTabFor(href)
    ).then((selected) => {
      const own = SHELL_TAB_IDS.find((tab) => tab === nativeShellTab());
      const target = SHELL_TAB_IDS.find((tab) => href === `/${tab}`);
      // 이 WebView는 곧 가려지므로 결과 안내는 전환한 탭에 쉘 토스트로(웹 토스트와 같은 3초)
      if (selected && target && toast) {
        void appBridge
          .showNativeToast({
            tab: target,
            id: `${target}-switch-${Date.now()}`,
            message: toast,
            duration: TAB_SWITCH_TOAST_MS,
            fullWidth: true,
          })
          .catch(() => {});
      } else if (toast) toastAfterNavigation(toast);
      replace(selected && own ? `/${own}` : href);
    });
  // 첫 화면(번치 만들기·참여 흐름)에서 탭 화면으로 가면 지금 화면을 덮은 채 바꿈(도착 화면이 첫 화면에 잠깐 그려지지 않게, #611)
  if (nativeShellTab() === null) void coverContextSwitch().then(move);
  else void move();
};

// 디자인 시스템 토스트 기본 표시 시간(액션 없음)과 같은 값
const TAB_SWITCH_TOAST_MS = 3000;

/** 사용자 선택 대기 중에는 타임아웃 없이 갤러리 응답 대기, 기존 브리지의 대기 정책 유지 */
export const galleryBridge = linkBridge<AppBridge, AppPostMessageSchema>({
  timeout: 0,
  throwOnError: ['pickGalleryImage'],
});

/** 소셜 로그인·Apple 재인증 창은 사용자가 끝낼 때까지 기다려야 하므로 타임아웃 없음, SDK 오류는 reject로 전달 */
export const loginBridge = linkBridge<AppBridge, AppPostMessageSchema>({
  timeout: 0,
  throwOnError: ['socialLogin', 'authorizeApple'],
});

/** 사진함 업로드용 선택·촬영·읽기, 앨범 저장, 설정 열기. 사용자 선택과 쉘의 사진 가공·내려받기를 기다려야 하므로 타임아웃 없음, 오류는 reject */
export const photoUploadBridge = linkBridge<AppBridge, AppPostMessageSchema>({
  timeout: 0,
  throwOnError: [
    'pickGalleryImages',
    'capturePhoto',
    'readPickedPhoto',
    'uploadPickedPhotos',
    'releasePickedPhotos',
    'saveImagesToAlbum',
    'openAppSettings',
  ],
});

/** 시스템 권한 팝업은 사용자가 응답할 때까지 기다려야 하므로 타임아웃 없음 */
export const permissionBridge = linkBridge<AppBridge, AppPostMessageSchema>({
  timeout: 0,
  throwOnError: ['requestPermission', 'getPermissionStatus'],
});

/**
 * 푸시 기기 정보 읽기: 토큰은 APNs 등록을 기다릴 수 있어 기본보다 넉넉한 제한 시간(10초)을 두고, 시간 초과·오류는 reject로 받아 호출부가 건너뜀
 * 푸시 등록은 앱 사용을 막으면 안 되므로 호출부가 오류를 삼키고 다음 기회에 다시 시도함
 */
export const pushDeviceBridge = linkBridge<AppBridge, AppPostMessageSchema>({
  timeout: 10_000,
  throwOnError: ['getPushDeviceRegistration', 'getPushInstallationId'],
});

/** 공유 시트는 사용자가 대상을 고를 때까지 기다리므로 타임아웃 없음, 실패는 reject(사용자 취소는 쉘이 오류 없이 끝냄) */
export const shareBridge = linkBridge<AppBridge, AppPostMessageSchema>({
  timeout: 0,
  throwOnError: ['share'],
});

/** 클립보드 읽기 전용: iOS는 사용자가 붙여넣기를 허용할 때까지 기다리므로 타임아웃 없음(복사는 기본 `appBridge`의 타임아웃을 씀) */
export const clipboardBridge = linkBridge<AppBridge, AppPostMessageSchema>({ timeout: 0 });
