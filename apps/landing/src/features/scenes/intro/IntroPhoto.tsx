import type { CSSProperties } from 'react';
import Image from 'next/image';
import photo01 from '../assets/photo01.webp';
import { FEED_CARD } from '../carousel/carouselLayout';
import { stagePx, type StageLayout } from '../lib/stage';
import { GRID } from './gridLayout';

// 사진은 폰 속 카드 비율로 그려 두고, 정사각형일 때는 위아래를 잘라 보여 줌
const CARD_RATIO = FEED_CARD.height / FEED_CARD.width;
const SQUARE_CROP = `${((CARD_RATIO - 1) / CARD_RATIO / 2) * 100}%`;
// 크기를 transform으로 바꾸므로 모서리는 배율만큼 나눠 화면에서 같은 크기로 유지
const PHOTO_RADIUS = 'calc(var(--photo-radius) * var(--stage-px) / var(--photo-scale, 1))';

/** 그리드에서 떠올라 02의 폰 화면 속 카드가 되는 사진 */
export function IntroPhoto({ layout }: { layout: StageLayout }) {
  const { cellRadius, photo } = GRID[layout];
  const size = stagePx(photo.end.size);

  return (
    <div
      data-intro="photo"
      aria-hidden="true"
      className="absolute opacity-0"
      style={
        {
          left: stagePx(photo.end.x),
          top: stagePx(photo.end.y),
          width: size,
          height: size,
          '--photo-radius': cellRadius,
          '--photo-crop': 1,
        } as CSSProperties
      }
    >
      <div
        className="absolute inset-0"
        style={{
          borderRadius: PHOTO_RADIUS,
          boxShadow: `0 ${stagePx(30)} ${stagePx(60)} rgb(0 0 0 / calc(var(--lift, 0) * 40%))`,
        }}
      />
      <div
        className="absolute inset-x-0 top-1/2 -translate-y-1/2"
        style={{
          height: `${CARD_RATIO * 100}%`,
          clipPath: `inset(calc(var(--photo-crop) * ${SQUARE_CROP}) 0 round ${PHOTO_RADIUS})`,
        }}
      >
        {/* 크기를 줄여 받으면 브라우저가 다시 줄여 흐려지므로 저장한 크기 그대로 받음 */}
        <Image src={photo01} alt="" fill unoptimized className="object-cover" />
      </div>
    </div>
  );
}
