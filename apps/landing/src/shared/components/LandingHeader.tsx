'use client';

import Image from 'next/image';
import { APP_STORE_URL } from '../constants/links';
import { useHeaderState, type HeaderState } from '../hooks/useHeaderState';
import { Wordmark } from './Wordmark';

const BACKGROUND_CLASS = 'bg-primitive-white-alpha-5 backdrop-blur-[15px]';

// 다시 내려올 때는 배경이 이미 깔려 있고, 숨거나 맨 위에 닿을 때만 배경이 서서히 사라짐
const STATE_CLASS: Record<HeaderState, string> = {
  top: 'backdrop-blur-[0px] transition-[translate,background-color,backdrop-filter]',
  hidden:
    '-translate-y-full backdrop-blur-[0px] transition-[translate,background-color,backdrop-filter] focus-within:translate-y-0 focus-within:bg-primitive-white-alpha-5 focus-within:backdrop-blur-[15px]',
  scrolled: `${BACKGROUND_CLASS} transition-[translate]`,
};

export function LandingHeader() {
  const state = useHeaderState();

  return (
    <header
      data-state={state}
      className={`unit-header text-text-inversed desktop:px-120 desktop:py-16 fixed inset-x-0 top-0 z-10 px-16 py-10 duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] forced-color-adjust-none motion-reduce:transition-none ${STATE_CLASS[state]}`}
    >
      <div className="desktop:max-w-1200 mx-auto flex items-center justify-between">
        <Wordmark role="img" aria-label="bunch" className="desktop:h-29 desktop:w-115 h-19 w-76" />
        <a
          href={APP_STORE_URL}
          aria-label="App Store에서 받기"
          className="bg-surface-primary text-primitive-gray-800 typography-label-3-medium desktop:typography-label-1-medium desktop:h-50 desktop:gap-6 desktop:pr-18 desktop:pl-16 relative flex h-38 items-center gap-4 rounded-full px-12 whitespace-nowrap before:absolute before:inset-x-0 before:-inset-y-4"
        >
          <Image src="/icons/apple.svg" alt="" width={20} height={20} className="size-20" />
          <span>
            App Store<span className="desktop:inline hidden">에서 받기</span>
          </span>
        </a>
      </div>
    </header>
  );
}
