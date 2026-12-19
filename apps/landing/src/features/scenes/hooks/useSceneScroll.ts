import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { useCallback, useRef, type RefObject } from 'react';
import { createCarouselTimeline } from '../carousel/carouselTimeline';
import { createIntroTimeline } from '../intro/introTimeline';
import { getScrollSegments } from '../lib/scrollPace';
import { STAGE_QUERY, type StageLayout } from '../lib/stage';

gsap.registerPlugin(useGSAP, ScrollTrigger);

// 둘 다 프로토타입의 관성(남은 거리를 초당 4.5배 속도로 따라감)과 비슷한 값. Lenis lerp는 60분의 1초 기준
const WHEEL_LERP = 4.5 / 60;
const TOUCH_SCRUB_SECONDS = 0.6;

const startSmoothWheel = () => {
  const lenis = new Lenis({ lerp: WHEEL_LERP });
  const tick = (seconds: number) => lenis.raf(seconds * 1000);

  lenis.on('scroll', () => ScrollTrigger.update());
  gsap.ticker.add(tick);
  gsap.ticker.lagSmoothing(0);

  return () => {
    gsap.ticker.remove(tick);
    gsap.ticker.lagSmoothing(500, 33);
    lenis.destroy();
  };
};

/** 스크롤한 만큼 장면을 진행하고, 지금 장면 시각을 읽는 함수를 반환. `layout`이 없으면 아무것도 하지 않음 */
export function useSceneScroll(rootRef: RefObject<HTMLElement | null>, layout: StageLayout | null) {
  const sceneRef = useRef<gsap.core.Timeline>(null);

  useGSAP(
    () => {
      const root = rootRef.current;
      if (!root || !layout) return;

      // 관성은 한쪽에만 적용(휠은 Lenis, 터치는 scrub)
      const isTouch = window.matchMedia(STAGE_QUERY.touch).matches;
      const scene = gsap
        .timeline({ paused: true })
        .add(createIntroTimeline(root, layout), 0)
        .add(createCarouselTimeline(root, layout), 0);
      sceneRef.current = scene;
      const scroll = gsap.timeline({
        defaults: { ease: 'none', immediateRender: false },
        scrollTrigger: {
          trigger: root,
          start: 'top top',
          end: 'bottom bottom',
          scrub: isTouch ? TOUCH_SCRUB_SECONDS : true,
        },
      });

      getScrollSegments(layout).forEach(({ from, until, screens }) => {
        scroll.fromTo(scene, { time: from }, { time: until, duration: screens });
      });

      return isTouch ? undefined : startSmoothWheel();
    },
    { dependencies: [layout], revertOnUpdate: true },
  );

  return useCallback(() => sceneRef.current?.time() ?? 0, []);
}
