'use client';

import { toast as sonnerToast } from 'sonner';
import { cn } from '../../../utils';
import { type ToastAction, type ToastIcon, Toast } from './Toast';

// 노출 시간: Figma 공통 모션(토스트 모션)은 단순 완료 안내 3초, 액션 버튼 포함 5초
const DEFAULT_DURATION = 3000;
const ACTION_DURATION = 5000;

// 앱이 화면 요소에 `data-toast-anchor`를 달면 토스트가 그 위에 놓임. 값마다 요소 위 끝과 토스트 아래 끝 사이 간격(px)이 다름
// wrapper: 화면 하단 고정 영역(버튼·입력란) 바로 위 4px, tab-bar: 하단 탭 막대 영역 위 16px, floating: 플로팅 버튼 위 16px
// floating은 탭 막대가 함께 보이면 치지 않음(탭 막대 기준을 지키고 플로팅 버튼은 가려져도 됨)
const ANCHOR_GAPS: Record<string, number> = { wrapper: 4, 'tab-bar': 16, floating: 16 };
const ANCHOR_INSET_VAR = '--toast-anchor-inset';

/**
 * 보이는 앵커 중 가장 높은 위 끝까지 화면 아래에서의 거리(+간격)를 CSS 변수로 올려 Toaster가 아래 여백에 쓰게 함
 * 토스트를 띄우는 순간 재므로 키보드·입력란 줄 수·화면 전환 뒤 위치가 그대로 반영됨. 앵커가 없으면 변수를 지워 기본 위치(Safe Area + 16px)를 씀
 * 화면 전환 중 나가는 화면(`inert`)과 숨겨진(크기 0) 요소는 건너뜀. 탭 막대가 보이면 플로팅 버튼 앵커는 건너뜀
 */
const syncAnchorInset = () => {
  const visible = [...document.querySelectorAll<HTMLElement>('[data-toast-anchor]')].flatMap(
    (anchor) => {
      const kind = anchor.dataset.toastAnchor ?? '';
      const gap = ANCHOR_GAPS[kind];
      if (gap === undefined || anchor.closest('[inert]')) return [];
      const { top, width, height } = anchor.getBoundingClientRect();
      if (width === 0 || height === 0) return [];
      return [{ kind, top, gap }];
    },
  );
  const hasTabBar = visible.some(({ kind }) => kind === 'tab-bar');
  let inset = 0;
  for (const { kind, top, gap } of visible) {
    if (hasTabBar && kind === 'floating') continue;
    inset = Math.max(inset, window.innerHeight - top + gap);
  }
  const root = document.documentElement;
  if (inset > 0) root.style.setProperty(ANCHOR_INSET_VAR, `${inset}px`);
  else root.style.removeProperty(ANCHOR_INSET_VAR);
};

export type ToastOptions = {
  icon?: ToastIcon | undefined;
  action?: ToastAction | undefined;
  /** 자동으로 닫히는 시간(ms). `Infinity`면 자동 닫힘 없음 */
  duration?: number | undefined;
  /** 기본은 목록 폭(화면 폭 − 좌우 여백)으로 펼침(글자는 왼쪽, 액션 버튼은 오른쪽 끝). `false`면 내용 폭으로 가운데 */
  fullWidth?: boolean | undefined;
  /** 뜨는 자리. 기본은 아래(`bottom`)이고 `top`은 헤더 바로 아래(Figma 사진 캡션 화면처럼 입력 중 키보드에 가리지 않아야 할 때) */
  position?: 'top' | 'bottom' | undefined;
};

/** 앱이 대신 띄울 아래쪽 토스트 한 건(노출 시간은 기본값을 채운 값, `null`이면 자동 닫힘 없음) */
export type ToastPresentation = {
  message: string;
  icon?: ToastIcon | undefined;
  action?: ToastAction | undefined;
  duration: number | null;
  fullWidth: boolean;
  /** true면 앞서 띄운 같은 토스트를 새로 띄우지 않고 그 자리에서 노출 시간만 다시 셈(`Toaster`의 `ignoreRepeatsOf`) */
  refresh?: boolean | undefined;
};

/**
 * 앱이 아래쪽 토스트를 다른 방법(예: iOS 쉘의 네이티브 토스트)으로 띄울 때 등록하는 표시 방법
 * `show`가 true면 웹 토스트를 그리지 않음. 웹 토스트를 그릴 때는 `hide`로 앱 쪽 토스트를 닫아 한 번에 하나만 보이게 함
 */
export type ToastPresenter = {
  show: (_toast: ToastPresentation) => boolean;
  hide: () => void;
};

let presenter: ToastPresenter | null = null;

/** 표시 방법을 등록하고 해제 함수를 돌려줌. 나중에 등록한 것이 이김 */
export const setToastPresenter = (next: ToastPresenter) => {
  presenter = next;
  return () => {
    if (presenter !== next) return;
    presenter = null;
    next.hide();
    // 앱 쪽에 떠 있던 토스트가 닫혔으니 다음 같은 문구는 새로 띄움
    if (showing?.webId === undefined) showing = null;
  };
};

// 떠 있는 동안 다시 오면 새로 띄우지 않을 문구(`Toaster`의 `ignoreRepeatsOf`)와, 그중 지금 떠 있는 토스트
// webId는 웹으로 그렸을 때의 sonner id(앱 쪽 표시면 없음), 닫히거나 시간이 지나면 비움
let repeatIgnored: ReadonlySet<string> = new Set();
let showing: {
  message: string;
  position: 'top' | 'bottom';
  until: number;
  webId?: string | number;
  nudged?: boolean;
} | null = null;

/** 반복을 묶을 문구를 등록하고 해제 함수를 돌려줌. 나중에 등록한 것이 이김(등록·해제 때 떠 있던 기록은 비움) */
export const setIgnoredToastRepeats = (messages: readonly string[]) => {
  const next = new Set(messages);
  repeatIgnored = next;
  showing = null;
  return () => {
    if (repeatIgnored !== next) return;
    repeatIgnored = new Set();
    showing = null;
  };
};

/**
 * 토스트 표시. 새 토스트는 이전 토스트를 대체해 노출 시간을 처음부터 다시 계산
 * 등록한 문구가 아직 떠 있으면 새로 띄우지 않고 그 자리에서 노출 시간만 다시 셈(Toast.spec.md 「반복 새로 고침」)
 */
export const toast = (
  message: string,
  { icon, action, duration, fullWidth = true, position = 'bottom' }: ToastOptions = {},
) => {
  const now = Date.now();
  const resolvedDuration = duration ?? (action ? ACTION_DURATION : DEFAULT_DURATION);
  // 자동으로 닫히지 않는 토스트는 앱 쪽 표시(닫힘을 알 수 없음)에서 영영 묶이지 않게 제외
  const entry: typeof showing =
    !repeatIgnored.has(message) || action || !Number.isFinite(resolvedDuration)
      ? null
      : { message, position, until: now + resolvedDuration };
  // 웹 토스트는 닫힐 때(release) 기록을 비우므로 그대로 떠 있다고 봄(sonner가 화면이 숨겨진 동안 타이머를 멈춤)
  // 앱 쪽 표시는 닫힘을 알 수 없어 노출 시간으로 추정
  const previous =
    entry &&
    showing?.message === message &&
    showing.position === position &&
    (showing.webId !== undefined || now < showing.until)
      ? showing
      : null;
  if (!previous) sonnerToast.dismiss();
  showing = entry;
  const release = () => {
    if (entry && showing === entry) showing = null;
  };
  // 위쪽 토스트는 하단 고정 요소와 겹치지 않아 늘 웹으로 그림. 웹에 떠 있는 같은 토스트는 웹에서 새로 고침(쉘이 거절한 뒤 다시 등장하지 않게)
  if (position === 'bottom' && presenter && previous?.webId === undefined) {
    const presentation: ToastPresentation = {
      message,
      icon,
      action,
      duration: Number.isFinite(resolvedDuration) ? resolvedDuration : null,
      fullWidth,
      ...(previous && { refresh: true }),
    };
    if (presenter.show(presentation)) return;
  }
  presenter?.hide();
  syncAnchorInset();
  // 같은 동작에서 화면 상태를 바꾸고(탭 막대가 다시 나타남 등) 토스트를 부르면 DOM이 아직 옛 상태이므로, 반영된 다음 프레임에 한 번 더 잼
  requestAnimationFrame(syncAnchorInset);

  const nudged = previous?.webId !== undefined && !previous.nudged;
  if (entry) entry.nudged = nudged;
  const webId = sonnerToast.custom(
    (toastId) => (
      <Toast
        // Toaster가 항목을 목록 폭(w-full)으로 펴 두므로, 내용 폭이면 Toast를 그 안에서 가운데 정렬
        className={cn('pointer-events-auto', fullWidth ? 'w-full' : 'mx-auto')}
        icon={icon}
        action={
          action && {
            label: action.label,
            onClick: () => {
              action.onClick();
              sonnerToast.dismiss(toastId);
            },
          }
        }
      >
        {message}
      </Toast>
    ),
    {
      // 같은 id면 sonner가 애니메이션 없이 그 자리에서 바꿈. 남은 시간은 duration이 바뀔 때만 다시 채워서(sonner 2.0.8)
      // ponytail: 새로 고칠 때마다 1ms를 번갈아 더해 처음부터 세게 함, sonner가 갱신 시 재시작을 지원하면 제거
      ...(previous?.webId !== undefined && { id: previous.webId }),
      duration: resolvedDuration + (nudged ? 1 : 0),
      position: position === 'top' ? 'top-center' : 'bottom-center',
      onDismiss: release,
      onAutoClose: release,
    },
  );
  if (entry) entry.webId = webId;
};
