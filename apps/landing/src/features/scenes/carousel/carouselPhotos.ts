import type { StaticImageData } from 'next/image';
import photo01 from '../assets/photo01.webp';
import photo02 from '../assets/photo02.webp';
import photo03 from '../assets/photo03.webp';
import photo04 from '../assets/photo04.webp';
import photo05 from '../assets/photo05.webp';
import photo06 from '../assets/photo06.webp';
import photo07 from '../assets/photo07.webp';
import photo08 from '../assets/photo08.webp';

export type CarouselPhoto = {
  image: StaticImageData;
  /** 카드 비율에 맞춰 자를 때 남기는 쪽. 시안의 자르기 위치 */
  anchor: 'top' | 'center' | 'bottom';
};

/** 캐러셀 순서. 첫 사진은 01 인트로에서 폰으로 들어가는 사진 */
export const CAROUSEL_PHOTOS: CarouselPhoto[] = [
  { image: photo01, anchor: 'center' },
  { image: photo02, anchor: 'center' },
  { image: photo03, anchor: 'center' },
  { image: photo04, anchor: 'bottom' },
  { image: photo05, anchor: 'bottom' },
  { image: photo06, anchor: 'center' },
  { image: photo07, anchor: 'top' },
  { image: photo08, anchor: 'center' },
];
