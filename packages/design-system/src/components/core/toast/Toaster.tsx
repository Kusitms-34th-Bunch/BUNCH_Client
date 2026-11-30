'use client';

import { useEffect } from 'react';
import { Toaster as SonnerToaster } from 'sonner';
import { cn } from '../../../utils';
import { setIgnoredToastRepeats } from './showToast';

// 아래 여백: 기본 Safe Area + 16px. --safe-area-bottom은 앱이 정의하고, 없으면 env() 사용(docs/architecture/mobile-shell.md)
// 화면 하단 고정 영역·탭 막대 위에 놓아야 하면 toast()가 --toast-anchor-inset(화면 아래에서의 거리)을 채우고, 더 높은 쪽을 씀
const BOTTOM_OFFSET =
  'max(calc(var(--safe-area-bottom, env(safe-area-inset-bottom, 0px)) + var(--spacing-s8)), var(--toast-anchor-inset, 0px))';

// 위 여백(`position: 'top'`): Safe Area + 헤더 48px + 1px. Figma 사진 캡션 화면의 토스트가 헤더 바로 아래(y 93, 헤더 끝 92)에 놓임
const TOP_OFFSET = 'calc(var(--safe-area-top, env(safe-area-inset-top, 0px)) + 49px)';

// Figma 공통 모션(토스트 모션): Smart animation, easing 0, 0, 0.35, 1, 350ms, 5px 이동 + 투명도 0%↔100%
// sonner는 --y 변수와 transition으로 움직이므로 항목(li)에서 같은 변수와 transition을 !important로 덮어씀
// 퇴장은 sonner가 제거 표시 200ms 뒤에 항목을 없애서 350ms를 다 못 쓰고 중간에 끊기므로(실측: 투명도 0.19에서 갑자기 사라짐) 같은 곡선으로 200ms에 끝나게 함
// 동작 줄이기에서는 이동·높이 전환을 빼고 투명도 전환만 남김(sonner 기본 CSS의 전환 비활성을 !important가 덮으므로 transition 목록도 따로 줄임)
// Tailwind가 소스에서 클래스를 정적으로 찾으므로 문자열을 보간하지 않고 그대로 씀
const TOAST_MOTION = cn(
  '[transition:transform_350ms_cubic-bezier(0,0,0.35,1),opacity_350ms_cubic-bezier(0,0,0.35,1),height_350ms_cubic-bezier(0,0,0.35,1)]!',
  'data-[removed=true]:[transition:transform_200ms_cubic-bezier(0,0,0.35,1),opacity_200ms_cubic-bezier(0,0,0.35,1),height_200ms_cubic-bezier(0,0,0.35,1)]!',
  'data-[mounted=false]:[--y:translateY(5px)]! data-[removed=true]:[--y:translateY(5px)]!',
  'motion-reduce:[transition:opacity_350ms_cubic-bezier(0,0,0.35,1)]! motion-reduce:data-[removed=true]:[transition:opacity_200ms_cubic-bezier(0,0,0.35,1)]!',
  'motion-reduce:data-[mounted=false]:[--y:translateY(0)]! motion-reduce:data-[removed=true]:[--y:translateY(0)]!',
  // 위쪽 토스트(`position: 'top'`)는 방향이 반대: 등장은 5px 아래로 내려오며(Slide down), 퇴장은 5px 위로(Slide up) — 화면설계서 사진 캡션 3번
  'data-[y-position=top]:data-[mounted=false]:[--y:translateY(-5px)]! data-[y-position=top]:data-[removed=true]:[--y:translateY(-5px)]!',
  'motion-reduce:data-[y-position=top]:data-[mounted=false]:[--y:translateY(0)]! motion-reduce:data-[y-position=top]:data-[removed=true]:[--y:translateY(0)]!',
);

export type ToasterProps = {
  /** 떠 있는 동안 다시 와도 새로 띄우지 않을 문구(예: 연달아 날 수 있는 공통 실패 안내) */
  ignoreRepeatsOf?: readonly string[] | undefined;
};

/** 화면을 그리는 앱의 최상위 layout에 한 번만 배치 */
export const Toaster = ({ ignoreRepeatsOf }: ToasterProps) => {
  const ignoredKey = ignoreRepeatsOf?.length ? JSON.stringify(ignoreRepeatsOf) : '';
  // 배열을 새로 만들어 넘겨도 다시 등록하지 않게 내용으로 비교
  useEffect(
    () => (ignoredKey ? setIgnoredToastRepeats(JSON.parse(ignoredKey) as string[]) : undefined),
    [ignoredKey],
  );
  return (
    <SonnerToaster
      position="bottom-center"
      visibleToasts={1}
      offset={{ bottom: BOTTOM_OFFSET, top: TOP_OFFSET }}
      mobileOffset={{ bottom: BOTTOM_OFFSET, top: TOP_OFFSET }}
      // 항목(li)을 목록 폭으로 펴서 안의 Toast를 내용 폭으로 가운데 정렬
      // 목록·항목의 빈 자리(목록 폭)는 터치를 통과시켜 아래 탭 막대·버튼을 막지 않음. 보이는 Toast만 받음
      className="pointer-events-none"
      toastOptions={{ unstyled: true, className: cn('pointer-events-none w-full', TOAST_MOTION) }}
      customAriaLabel="알림"
    />
  );
};
