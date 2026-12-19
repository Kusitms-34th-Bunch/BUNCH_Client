import gsap from 'gsap';
import { useEffect, useRef, useState } from 'react';
import type { StageLayout } from '../lib/stage';
import type { CardRenderer } from './cardRenderer';
import { advanceDrift, getStripFrame, STRIP_STEP, type StripFrame } from './cardStrip';

// three.js와 사진을 받기 시작하는 시각. 화면이 멈춰 있는 구간(1.15~2)이라 준비하느라 끊겨도 티가 나지 않음
const LOAD_STEP = 1.2;
// 다른 탭에 다녀온 뒤 카드가 한꺼번에 밀리지 않게 하는 상한
const MAX_FRAME_SECONDS = 0.064;

/** 장면 시각에 맞춰 캐러셀을 매 프레임 그리고, 폰 화면에 띄울 사진 번호를 알림 */
export function useCardStrip(layout: StageLayout, getStep: () => number) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const plainCardsRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isNear, setIsNear] = useState(false);
  const [isPlain, setIsPlain] = useState(false);

  useEffect(() => {
    let renderer: CardRenderer | undefined;
    let isLoading = false;
    let isStopped = false;
    let isShown = false;
    let drift = 0;
    let previousStep = 0;

    const load = async () => {
      isLoading = true;
      try {
        const { createCardRenderer } = await import('./cardRenderer');
        if (!isStopped && canvasRef.current)
          renderer = createCardRenderer(canvasRef.current, layout);
      } catch {
        // WebGL을 쓸 수 없거나 파일을 받지 못하면 휘지 않는 카드로 대체
        if (!isStopped) setIsPlain(true);
      }
    };

    const tick = (_time: number, deltaTime: number) => {
      const step = getStep();
      if (step >= LOAD_STEP && !isLoading) {
        setIsNear(true);
        void load();
      }

      const isVisible = step >= STRIP_STEP.appear;
      if (!isVisible && !isShown) return;
      isShown = isVisible;

      const seconds = Math.min(deltaTime / 1000, MAX_FRAME_SECONDS);
      drift = advanceDrift(drift, { previousStep, step, seconds });
      previousStep = step;
      const frame = getStripFrame(step, drift);
      renderer?.draw(frame);
      if (plainCardsRef.current) placePlainCards(plainCardsRef.current, frame);
      setActiveIndex(frame.activeIndex);
    };

    gsap.ticker.add(tick);
    return () => {
      isStopped = true;
      gsap.ticker.remove(tick);
      renderer?.dispose();
    };
  }, [layout, getStep]);

  return { canvasRef, plainCardsRef, activeIndex, isNear, isPlain };
}

function placePlainCards(container: HTMLElement, { cards }: StripFrame) {
  cards.forEach(({ left, top, opacity, distance }, index) => {
    const element = container.children[index];
    if (!(element instanceof HTMLElement)) return;
    // 폰보다 넓은 카드의 양옆이 드러나지 않게 폰 뒤에서 숨김
    element.style.opacity = String(opacity * gsap.utils.clamp(0, 1, (distance - 60) / 190));
    element.style.transform = `translate(calc(${left} * var(--stage-px)), calc(${top} * var(--stage-px)))`;
  });
}
