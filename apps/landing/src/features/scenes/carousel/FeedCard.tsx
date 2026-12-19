import Image from 'next/image';
import { feedText } from '@/app/fonts/feedText';
import feedAvatar from '../assets/feedAvatar.webp';
import { stagePx } from '../lib/stage';
import { FEED_CARD } from './carouselLayout';
import { CAROUSEL_PHOTOS } from './carouselPhotos';
import { FEED_COPY } from './feedCopy';

const PIN_PATH =
  'M3.2 0a3.2 3.2 0 0 1 2.26 5.46L3.94 6.99a1.04 1.04 0 0 1-1.48 0L.94 5.46A3.2 3.2 0 0 1 3.2 0Zm0 2.1a1.08 1.08 0 1 0 0 2.16 1.08 1.08 0 0 0 0-2.16Z';
const CALENDAR_PATH =
  'M4.64 0c.18 0 .32.14.32.32v.4h.4c.57 0 1.04.47 1.04 1.04v4.32c0 .57-.47 1.04-1.04 1.04H1.04C.47 7.12 0 6.65 0 6.08V1.76C0 1.19.47.72 1.04.72h.4v-.4a.32.32 0 0 1 .64 0v.4h2.23v-.4c0-.18.15-.32.33-.32Zm-3.6 1.37c-.22 0-.4.17-.4.39v1.12h5.11V1.76c0-.22-.17-.4-.39-.4h-.4v.4a.32.32 0 0 1-.65 0v-.4H2.08v.4a.32.32 0 0 1-.64 0v-.4h-.4Z';

// Figma 배경 흐림 2.7은 CSS blur의 절반 값
const EDGE_BLUR = `blur(${stagePx(1.35)})`;

type FeedCardProps = {
  activeIndex: number;
  /** 사진이 바뀌지 않는 화면에서는 보이는 사진만 받음 */
  isStill?: boolean;
};

/** 폰 화면 속 첫 피드 카드. 폰 가운데에 온 사진과 제목으로 바뀜 */
export function FeedCard({ activeIndex, isStill = false }: FeedCardProps) {
  const { left, top, width, height, radius } = FEED_CARD;

  return (
    <div
      className={`${feedText.className} absolute overflow-hidden`}
      style={{
        left: stagePx(left),
        top: stagePx(top),
        width: stagePx(width),
        height: stagePx(height),
        borderRadius: stagePx(radius),
      }}
    >
      {(isStill ? CAROUSEL_PHOTOS.slice(0, 1) : CAROUSEL_PHOTOS).map(({ image, anchor }, index) => (
        <Image
          key={image.src}
          src={image}
          alt=""
          fill
          unoptimized
          fetchPriority="low"
          className={`object-cover transition-opacity duration-450 ${index === activeIndex ? 'opacity-100' : 'opacity-0'}`}
          style={{ objectPosition: anchor }}
        />
      ))}
      {/* 가장자리로 갈수록 흐려지는 위아래 띠 */}
      <div
        className="absolute inset-x-0 top-0 mask-b-from-40% mask-b-to-100%"
        style={{ height: stagePx(54), backdropFilter: EDGE_BLUR }}
      />
      <div
        className="absolute inset-x-0 bottom-0 mask-t-from-40% mask-t-to-100%"
        style={{ height: stagePx(67), backdropFilter: EDGE_BLUR }}
      />
      {/* 화면 크기에 맞춰 글자까지 함께 커지도록 시안 좌표 그대로 그린 SVG */}
      <svg
        aria-hidden="true"
        viewBox={`0 0 ${width} ${height}`}
        textRendering="geometricPrecision"
        className="absolute inset-0 size-full fill-white"
      >
        <defs>
          <linearGradient id="feed-shade-top" x1="0" y1="0" x2="0" y2="1">
            <stop offset="24%" stopOpacity="0.3" />
            <stop offset="98%" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="feed-shade-bottom" x1="0" y1="1" x2="0" y2="0">
            <stop offset="16%" stopOpacity="0.6" />
            <stop offset="54%" stopOpacity="0.4" />
            <stop offset="90%" stopOpacity="0.08" />
            <stop offset="99%" stopOpacity="0" />
          </linearGradient>
          <clipPath id="feed-avatar">
            <circle cx="17.79" cy="18.93" r="9.16" />
          </clipPath>
        </defs>
        <rect width={width} height="54" fill="url(#feed-shade-top)" />
        <rect y="165" width={width} height="67" fill="url(#feed-shade-bottom)" />
        <image
          href={feedAvatar.src}
          x="8.63"
          y="9.77"
          width="18.33"
          height="18.33"
          clipPath="url(#feed-avatar)"
        />
        <circle cx="17.79" cy="18.93" r="9.16" fill="none" stroke="#eaeaea" strokeWidth="0.54" />
        <text x="31.28" y="17.44" fontSize="8.09" fontWeight="600" letterSpacing="-0.135">
          {FEED_COPY.author}
        </text>
        <text x="31.28" y="26.16" fontSize="6.47">
          {FEED_COPY.time}
        </text>
        <text x="8.63" y="193.85" fontSize="8.63" fontWeight="600" letterSpacing="-0.135">
          {FEED_COPY.titles[activeIndex]}
        </text>
        <g opacity="0.8" fontSize="7.01">
          <path d={PIN_PATH} fillRule="evenodd" transform="translate(9.74 201.58)" />
          <text x="20.49" y="207.15" textDecoration="underline">
            {FEED_COPY.place}
          </text>
          <path d={CALENDAR_PATH} fillRule="evenodd" transform="translate(9.74 214.81)" />
          <text x="20.49" y="220.35">
            {FEED_COPY.date}
          </text>
        </g>
      </svg>
    </div>
  );
}
