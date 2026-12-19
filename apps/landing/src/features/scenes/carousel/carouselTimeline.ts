import gsap from 'gsap';
import type { StageLayout } from '../lib/stage';
import { GRID } from '../intro/gridLayout';
import { STRIP_STEP } from './cardStrip';
import { getFeedCardRect } from './carouselLayout';

/** 02 손·캐러셀로 넘어가는 움직임. 카드의 흐름은 `useCardStrip`이 맡음 */
export function createCarouselTimeline(root: HTMLElement, layout: StageLayout) {
  const photo = root.querySelector('[data-intro="photo"]');
  const grid = root.querySelector('[data-intro="grid"]');
  const phone = root.querySelector('[data-carousel="phone"]');
  const { x, y, size } = GRID[layout].photo.end;
  const card = getFeedCardRect(layout);
  const scale = card.width / size;

  return (
    gsap
      .timeline({ defaults: { ease: 'power2.inOut' } })
      .to(grid, { autoAlpha: 0, duration: 0.4, ease: 'none' }, 3.5)
      .to(
        photo,
        {
          scale,
          xPercent: ((card.x + card.width / 2 - (x + size / 2)) / size) * 100,
          yPercent: ((card.y + card.height / 2 - (y + size / 2)) / size) * 100,
          '--photo-scale': scale,
          '--photo-radius': card.radius,
          '--photo-crop': 0,
          '--lift': 0,
          // 폰이 자리 잡는 시각(4.4)에 함께 도착
          duration: 0.9,
        },
        3.5,
      )
      // 아래 320px에서 등장(시안 높이 900 기준 비율)
      .fromTo(
        phone,
        { autoAlpha: 0, yPercent: (320 / 900) * 100 },
        { autoAlpha: 1, yPercent: 0, duration: 0.8 },
        3.6,
      )
      .to(photo, { autoAlpha: 0, duration: 0.1, ease: 'none' }, 4.4)
      // 카드 흐름이 끝날 때까지 장면 시각이 진행되도록 길이 확보
      .set({}, {}, STRIP_STEP.end)
  );
}
