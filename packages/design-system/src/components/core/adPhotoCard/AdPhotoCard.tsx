import { useId, type ComponentProps, type MouseEvent } from 'react';
import { FillCircleCheckLargeIcon, FillMapPinSmallIcon, LineDotsMediumIcon } from '../../../icons';
import { cn } from '../../../utils';
import { ColorBadge } from '../colorBadge';
import { IconButton } from '../iconButton';
import { PlacePickButton } from '../placePickButton';
import { ProfileImage } from '../profileImage';
import hiddenMotion from './hiddenMotion.module.css';

export type AdPhotoCardProps = Omit<ComponentProps<'article'>, 'children' | 'title'> & {
  /** 장소 이름(예: 「플로디스튜디오」) */
  title: string;
} & (
    | {
        /** 숨김 처리한 카드(Figma `State=Hidden`): 사진 대신 체크 모션과 안내 글자만 보임 */
        state: 'hidden';
        /** 숨김 안내 글자. 기본값 「장소를 숨김 처리 했어요」 */
        hiddenLabel?: string | undefined;
      }
    | {
        state?: 'default' | undefined;
        /** 배경 사진. 없으면 회색 바탕과 옅은 그라데이션(어드민 등록 미리보기의 빈 카드, Figma 9023:71570) */
        imageSrc?: string | undefined;
        /** 사진 대체 글자. 기본은 빈 글자(장식) */
        imageAlt?: string | undefined;
        /** 위쪽 로고 */
        logoSrc?: string | undefined;
        /** 위쪽 배지. 기본값 「BUNCH SPOT」 */
        badge?: string | undefined;
        /** 홍보 문구(예: 「여기서 뭉쳐봐요!」) */
        tagline: string;
        /** 소개(예: 「도자기 원데이 클래스」) */
        description?: string | undefined;
        /** 위치 글자(예: 「서울숲역 도보 7분」) */
        location?: string | undefined;
        /** 아래 태그 칩(예: 「최대 4인」) */
        tags?: readonly string[] | undefined;
        /** 현재 번치의 콕한 장소에 담겨 있음 */
        picked: boolean;
        /** 「콕하기」·「콕 했어요」를 눌렀을 때 */
        onPick: () => void;
        /** 더보기(⋯)를 눌렀을 때(숨기기 메뉴) */
        onMore: () => void;
        /** 더보기 버튼 접근성 이름. 기본값 `<장소 이름> 광고 더보기` */
        moreLabel?: string | undefined;
        /** 제목 요소 태그. 기본 h3(피드 화면의 h2 아래) */
        titleAs?: 'h2' | 'h3' | 'p' | undefined;
        /** 사진 영역을 누르면 열 링크(외부 링크). 없으면 사진은 누를 수 없음 */
        link?:
          | {
              href: string;
              /** 새 탭으로 열지(`_blank`). 없으면 같은 창 이동 */
              target?: '_blank' | undefined;
              /** 링크 접근성 이름 */
              label: string;
              /** 링크를 눌렀을 때(이동 전, `preventDefault`로 이동을 막을 수 있음) */
              onClick?: ((_event: MouseEvent<HTMLAnchorElement>) => void) | undefined;
            }
          | undefined;
      }
  );

// Figma 그라데이션(토큰 없음, 디자인 값 유지)
const TOP_SCRIM = 'linear-gradient(to bottom, rgba(0,0,0,0.35), rgba(0,0,0,0))';
const BOTTOM_SCRIM =
  'linear-gradient(to top, rgba(0,0,0,0.6) 27.864%, rgba(0,0,0,0.5) 51.302%, rgba(0,0,0,0.08) 85.006%, rgba(0,0,0,0) 98.116%)';
// 사진이 없는 빈 카드(Figma 9023:71570): 회색 바탕이라 더 옅게
const EMPTY_TOP_SCRIM =
  'linear-gradient(to bottom, rgba(0,0,0,0.22), rgba(0,0,0,0.1) 45%, rgba(0,0,0,0.03) 75%, rgba(0,0,0,0))';
const EMPTY_BOTTOM_SCRIM =
  'linear-gradient(to top, rgba(0,0,0,0.5), rgba(0,0,0,0.42) 18%, rgba(0,0,0,0.22) 45%, rgba(0,0,0,0.06) 75%, rgba(0,0,0,0))';

// 태블릿은 피드 카드(BundlePhoto 썸네일)와 같은 5:3
const frame = 'rounded-r10 relative aspect-4/5 tablet:aspect-5/3 w-full overflow-hidden';

/**
 * 광고(BUNCH SPOT) 사진 카드(Figma `Ad Photo Card`, `State=Default·Hidden`): 번들 사진 카드와 같은 4:5(태블릿 5:3)·모서리 24
 * 위쪽 로고·배지·홍보 문구·콕하기·더보기, 아래쪽 장소 이름·소개·위치·태그. 숨김이면 체크 모션과 안내 글자만
 * 기존 `Ad Card`와는 별개. `link`를 주면 사진 영역 전체가 링크(위쪽 버튼은 그대로 따로 눌림)
 */
export const AdPhotoCard = (props: AdPhotoCardProps) => {
  const titleId = useId();
  if (props.state === 'hidden') {
    const { state: _, hiddenLabel = '장소를 숨김 처리 했어요', title, className, ...rest } = props;
    return (
      <article
        aria-label={`광고 ${title}`}
        // 숨기기로 더보기 버튼이 사라지면 호출자가 이 카드로 초점을 옮길 수 있게 함
        tabIndex={-1}
        className={cn(
          frame,
          'bg-surface-secondary flex flex-col items-center justify-center outline-none',
          className,
        )}
        {...rest}
      >
        {/* 기본 상태부터 같은 자리에 있던 알림 영역에 글자만 채워 낭독되게 함. 화면에서는 아이콘 아래 */}
        <p role="status" className="typography-body-2-medium text-text-quinary order-1">
          {hiddenLabel}
        </p>
        <FillCircleCheckLargeIcon
          aria-hidden
          className={cn('text-icon-quaternary size-9', hiddenMotion.pop)}
        />
      </article>
    );
  }

  const {
    state: _,
    title,
    imageSrc,
    imageAlt = '',
    logoSrc,
    badge = 'BUNCH SPOT',
    tagline,
    description,
    location,
    tags,
    picked,
    onPick,
    onMore,
    moreLabel,
    titleAs: Title = 'h3',
    link,
    className,
    ...rest
  } = props;

  return (
    <article
      aria-label={`광고 ${title}`}
      // 사진을 받기 전·실패 시에도 흰 글자가 보이게 어두운 바탕
      className={cn(
        frame,
        'flex flex-col',
        imageSrc ? 'bg-surface-inversed' : 'bg-surface-tertiary',
        className,
      )}
      {...rest}
    >
      {/* 숨김으로 바뀔 때 낭독되도록 미리 둔 빈 알림 영역 */}
      <p role="status" className="sr-only" />
      {imageSrc ? (
        <img
          src={imageSrc}
          alt={imageAlt}
          decoding="async"
          loading="lazy"
          className="absolute inset-0 size-full object-cover"
        />
      ) : null}
      {link ? (
        // 사진 영역 전체를 덮는 링크. 위·아래 글자 층은 누름을 통과시키고 버튼만 받음
        <a
          href={link.href}
          target={link.target}
          rel={link.target ? 'noopener noreferrer' : undefined}
          aria-label={link.label}
          onClick={link.onClick}
          className="rounded-r10 focus-visible:outline-border-inversed absolute inset-0 focus-visible:outline-2 focus-visible:-outline-offset-4"
        />
      ) : null}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-28"
        style={{ backgroundImage: imageSrc ? TOP_SCRIM : EMPTY_TOP_SCRIM }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-34"
        style={{ backgroundImage: imageSrc ? BOTTOM_SCRIM : EMPTY_BOTTOM_SCRIM }}
      />
      <div
        className={cn(
          'pt-padding-p8 px-padding-p8 relative flex items-center',
          link && 'pointer-events-none',
        )}
      >
        <div className="gap-s4 flex min-w-0 flex-1 items-center">
          <ProfileImage
            size="XS"
            src={logoSrc}
            alt=""
            className="outline-border-tertiary outline -outline-offset-1"
          />
          <div className="gap-s2 flex min-w-0 flex-1 flex-col items-start">
            <span className="bg-primitive-white-alpha-20 rounded-r3 px-padding-p3 py-padding-p1 typography-caption-1-regular text-text-inversed">
              {badge}
            </span>
            <p className="px-padding-p2 typography-caption-1-medium text-text-inversed w-full truncate">
              {tagline}
            </p>
          </div>
        </div>
        <div className="gap-s6 flex shrink-0 items-center">
          {/* 글자가 바뀌어도 폭이 같게 88(Figma) */}
          <PlacePickButton
            picked={picked}
            onClick={onPick}
            aria-describedby={titleId}
            className="pointer-events-auto w-22"
          />
          {/* 아이콘 20px, 누르는 영역은 before로 40px */}
          <IconButton
            variant="plain"
            // 사진 위 아이콘이라 배경 없이 흐려짐(Figma 8332:57930 A)
            press="fade"
            aria-label={moreLabel ?? `${title} 광고 더보기`}
            onClick={onMore}
            className="text-icon-inversed focus-visible:outline-border-inversed pointer-events-auto before:-inset-2.5"
          >
            <LineDotsMediumIcon aria-hidden />
          </IconButton>
        </div>
      </div>
      <div
        className={cn(
          'px-padding-p8 pb-padding-p8 gap-s5 relative mt-auto flex flex-col',
          link && 'pointer-events-none',
        )}
      >
        <Title
          id={titleId}
          className="typography-body-1-semi-bold text-text-inversed wrap-break-word"
        >
          {title}
        </Title>
        {description || location ? (
          <div className="gap-s2 typography-body-4-regular text-text-inversed flex flex-col items-start opacity-80">
            {description ? <span>{description}</span> : null}
            {location ? (
              <span className="gap-s1 flex items-end">
                <FillMapPinSmallIcon aria-hidden className="text-icon-quaternary shrink-0" />
                <span>
                  <span className="sr-only">위치 </span>
                  {location}
                </span>
              </span>
            ) : null}
          </div>
        ) : null}
        {tags && tags.length > 0 ? (
          <ul className="gap-s3 flex flex-wrap">
            {tags.map((tag, index) => (
              <li key={`${tag}-${index}`}>
                <ColorBadge size="sm" color="gray">
                  {tag}
                </ColorBadge>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </article>
  );
};
