import type { RefObject } from 'react';
import Image from 'next/image';
import { stagePx } from '../lib/stage';
import { CARD, STILL_STRIP } from './cardStrip';
import { CAROUSEL_PHOTOS } from './carouselPhotos';

type PlainCardsProps = {
  /** 움직이는 화면에서 카드를 옮길 때 사용. 없으면 시안 배치 그대로 정지 */
  movingRef?: RefObject<HTMLDivElement | null>;
};

/** 휘지 않는 카드. 동작 줄이기의 정지 화면과 WebGL을 쓸 수 없는 기기에서 사용 */
export function PlainCards({ movingRef }: PlainCardsProps) {
  return (
    <div ref={movingRef}>
      {STILL_STRIP.cards.map(({ photoIndex, left, top, opacity }, index) => {
        const photo = CAROUSEL_PHOTOS[photoIndex];
        return (
          photo && (
            <div
              key={index}
              className="absolute top-0 left-0 overflow-hidden"
              style={{
                width: stagePx(CARD.width),
                height: stagePx(CARD.height),
                borderRadius: stagePx(CARD.radius),
                // 카드가 나올 차례가 되기 전에 받아도 01 위에 보이지 않도록 숨긴 채 시작
                opacity: movingRef ? 0 : opacity,
                transform: `translate(${stagePx(left)}, ${stagePx(top)})`,
              }}
            >
              <Image
                src={photo.image}
                alt=""
                fill
                unoptimized
                className="object-cover"
                style={{ objectPosition: photo.anchor }}
              />
            </div>
          )
        );
      })}
    </div>
  );
}
