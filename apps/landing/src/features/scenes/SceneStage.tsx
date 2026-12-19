'use client';

import { useRef, type CSSProperties } from 'react';
import { useSceneScroll } from './hooks/useSceneScroll';
import { useStageLayout } from './hooks/useStageLayout';
import { IntroGrid } from './intro/IntroGrid';
import { IntroLogo } from './intro/IntroLogo';
import { ScrollHint } from './intro/ScrollHint';
import { getScrollScreens } from './lib/scrollPace';

const SCROLL_LENGTH = {
  '--mobile-screens': getScrollScreens('mobile'),
  '--desktop-screens': getScrollScreens('desktop'),
} as CSSProperties;

/** 스크롤하는 동안 화면은 제자리에 있고 안의 장면이 바뀌는 영역 */
export function SceneStage() {
  const rootRef = useRef<HTMLDivElement>(null);
  const layout = useStageLayout();
  useSceneScroll(rootRef, layout);

  return (
    <div
      ref={rootRef}
      style={SCROLL_LENGTH}
      className="desktop:h-[calc(var(--desktop-screens)*100svh+100lvh)] motion-reduce:desktop:h-svh relative h-[calc(var(--mobile-screens)*100svh+100lvh)] motion-reduce:h-svh"
    >
      {/* 주소창이 접혀도 아래가 비지 않게 lvh까지 그리고, 배치는 주소창이 펼쳐진 svh 기준. 고대비 모드에서도 그림이 보이도록 색 유지 */}
      <div className="bg-surface-inversed-strong text-text-inversed sticky top-0 h-lvh overflow-hidden forced-color-adjust-none motion-reduce:h-svh">
        {/* 시안 화면을 가운데에 두는 기준 틀. 창이 더 넓으면 넘치는 부분까지 표시 */}
        <div className="unit-stage desktop:h-900 desktop:w-1440 absolute top-[50svh] left-1/2 h-812 w-375 -translate-1/2">
          {layout && <IntroGrid key={layout} layout={layout} />}
          <IntroLogo />
        </div>
        <div className="pointer-events-none absolute inset-x-0 top-0 h-svh">
          <ScrollHint />
        </div>
      </div>
    </div>
  );
}
