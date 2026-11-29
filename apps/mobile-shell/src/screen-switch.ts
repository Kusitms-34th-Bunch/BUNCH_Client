import { requireOptionalNativeModule } from 'expo';
import { setStatusBarHidden } from 'expo-status-bar';

type ScreenSwitchModule = {
  begin: (_label: string | null, _capSeconds: number | null) => Promise<boolean>;
  finish: () => Promise<void>;
  cancel: () => Promise<void>;
  // 이전 빌드에는 없음
  warmUpTabs?: () => Promise<void>;
  fadeOut?: () => Promise<void>;
  coverWithBackgroundSnapshot?: (
    _label: string | null,
    _capSeconds: number | null,
  ) => Promise<boolean>;
};

// 쉘의 네이티브 모듈(modules/screen-switch). Expo Go와 이전 개발 앱에는 없음
const ScreenSwitch = requireOptionalNativeModule<ScreenSwitchModule>('ScreenSwitch');

// 덮은 뒤 끝 신호가 오지 않으면(웹이 새 화면을 그리지 못함) 치우는 상한. 네이티브에도 같은 값을 넘김(JS가 멈춰도 치움)
const COVER_CAP_MS = 3000;
// 화면 맥락 전환(첫 화면 ↔ 탭 화면, 다시 불러오기)은 새 WebView가 문서·로그인 확인부터 하므로 더 기다림(#611, 실기기 미검증 값)
const CONTEXT_CAP_MS = 6000;
const CONTEXT_LABEL = '화면을 바꾸는 중';
const RELOAD_LABEL = '화면을 다시 불러오는 중';
let capTimer: ReturnType<typeof setTimeout> | undefined;

// 상태 바를 숨기면 위 안전 영역이 줄어 웹 레이아웃이 올라갔다 내려옴. 전환 동안(다시 보인 뒤 값이 돌아올 때까지) 웹에 주는 값을 고정
const INSETS_SETTLE_MS = 400;
let insetsHeld = false;
let releaseTimer: ReturnType<typeof setTimeout> | undefined;
const holdListeners = new Set<() => void>();
const setInsetsHeld = (held: boolean) => {
  clearTimeout(releaseTimer);
  if (insetsHeld === held) return;
  insetsHeld = held;
  holdListeners.forEach((listener) => listener());
};
const releaseInsetsLater = () => {
  clearTimeout(releaseTimer);
  releaseTimer = setTimeout(() => setInsetsHeld(false), INSETS_SETTLE_MS);
};
export const insetsHold = {
  subscribe: (listener: () => void) => {
    holdListeners.add(listener);
    return () => holdListeners.delete(listener);
  },
  get: () => insetsHeld,
};

const clearCap = () => {
  clearTimeout(capTimer);
  capTimer = undefined;
};

// 진행 중인 전환(덮기부터 끝·취소까지)과 그 세대. 거절된 begin·늦게 끝난 정리가 새 전환의 상태를 풀지 않게
let active = false;
let generation = 0;
// 화면 맥락 전환(#611): 덮은 뒤 첫 화면 ↔ 탭 화면이 바뀌기를 기다림(waiting) → 바뀜(switched). 바뀐 뒤 보이는 WebView가 다 그리면 걷음
// 바뀌기 전 화면(로그아웃한 탭이 로그인 화면을 그림)의 준비 신호로 걷지 않게 단계를 나눔
let context: 'waiting' | 'switched' | null = null;

// 덮기 공통: 덮지 못했거나(진행 중·동작 줄이기) 네이티브가 실패하면 고정을 바로 풂
const cover = async (run: () => Promise<boolean> | undefined, capMs: number) => {
  if (!ScreenSwitch || active) return false;
  active = true;
  const mine = ++generation;
  clearCap();
  // 덮기 전에 고정(덮은 뒤 상태 바를 숨기는 순간 바뀐 값이 웹에 가지 않게)
  setInsetsHeld(true);
  const covered = await Promise.resolve(run()).catch(() => false);
  if (mine !== generation) return false;
  if (!covered) {
    active = false;
    // 바로 풀지 않음: 앞 전환이 커지는 중이라 거절됐으면 그 전환의 고정(상태 바가 돌아온 뒤 400ms)을 지킴
    releaseInsetsLater();
    return false;
  }
  setStatusBarHidden(true, 'none');
  capTimer = setTimeout(() => void cancelScreenSwitch(), capMs);
  return true;
};

/** 번치 전환: 화면 전체를 붙잡아 덮음. 덮은 사진에 상태 바 글자가 들어 있어 진짜 상태 바는 숨김(겹쳐 보이지 않게) */
export const beginScreenSwitch = () =>
  cover(() => ScreenSwitch?.begin(null, COVER_CAP_MS / 1000), COVER_CAP_MS);

/**
 * 화면 맥락 전환(로그아웃·탈퇴 → 로그인, 온보딩 완료 → 탭 화면, #611): 지금 화면을 덮고 첫 화면 ↔ 탭 화면이 바뀌기를 기다림
 * 이 쉘에 페이드 마무리가 없으면 덮지 않음(걷을 수단이 없어 상한까지 남으므로)
 */
export const beginContextSwitch = async () => {
  if (!ScreenSwitch?.fadeOut) return false;
  const covered = await cover(
    () => ScreenSwitch?.begin(CONTEXT_LABEL, CONTEXT_CAP_MS / 1000),
    CONTEXT_CAP_MS,
  );
  if (covered) context = 'waiting';
  return covered;
};

/** 첫 화면 ↔ 탭 화면이 바뀜(쉘의 탭 화면 시작·끝). 덮고 기다리던 전환이면 다음 준비 신호로 걷게 함 */
export const markContextSwitched = () => {
  if (context === 'waiting') context = 'switched';
};

/**
 * 보이는 화면의 WebView 웹 프로세스가 끝나 다시 불러옴: 백그라운드로 갈 때 찍어 둔 화면으로 덮고 다 그리면 걷음(#611)
 * 찍어 둔 화면이 없거나(앱을 쓰는 중에 끝남) 오래됐으면 덮지 않음
 */
export const coverForReload = async () => {
  if (!ScreenSwitch?.coverWithBackgroundSnapshot || !ScreenSwitch.fadeOut) return false;
  const covered = await cover(
    () => ScreenSwitch?.coverWithBackgroundSnapshot?.(RELOAD_LABEL, CONTEXT_CAP_MS / 1000),
    CONTEXT_CAP_MS,
  );
  if (covered) context = 'switched';
  return covered;
};

/** 보이는 WebView가 다 그림(appReady): 맥락 전환이 바뀐 뒤면 덮개를 페이드로 걷음 */
export const settleContextSwitch = () => {
  if (context !== 'switched') return;
  void settle(() => ScreenSwitch?.fadeOut?.(), 'fade');
};

// 끝·취소: 이 전환의 정리만(그사이 새 전환이 시작됐으면 그 상태를 건드리지 않음)
const settle = async (run: () => Promise<void> | undefined, animation: 'fade' | 'none') => {
  const mine = generation;
  clearCap();
  try {
    await run();
  } finally {
    if (mine === generation) {
      active = false;
      context = null;
      setStatusBarHidden(false, animation);
      releaseInsetsLater();
    }
  }
};

export const finishScreenSwitch = () => settle(() => ScreenSwitch?.finish(), 'fade');

export const cancelScreenSwitch = () => settle(() => ScreenSwitch?.cancel(), 'none');

// 스플래시가 닫힌 뒤 이만큼 지나 숨은 탭을 미리 그림(지금 탭의 첫 그리기와 겹치지 않게, 처음 누르기 전에 끝나게 #608)
const WARM_UP_DELAY_MS = 300;

/** 숨은 탭 WebView를 하나씩 웹이 다 그릴 때까지 붙여 둠(처음 누른 탭이 늦게 열리지 않게, #532·#608). 동작 줄이기와 무관 */
export const warmUpTabsLater = () => {
  const timer = setTimeout(
    () => void ScreenSwitch?.warmUpTabs?.().catch(() => {}),
    WARM_UP_DELAY_MS,
  );
  return () => clearTimeout(timer);
};
