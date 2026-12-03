'use client';

import { Skeleton } from '@app/design-system';
import { BundleAuthorInfo, BundleInfo, BundlePhoto } from '@app/design-system/web';
import { bundleHeroKey } from '@/shared/lib/navigation/heroKeys';
import type { FeedBundle } from '../../lib/types';
import { hideLeftMemberImages } from '../../lib/deletedUserImage';

const noop = () => {};

type BundleDetailTopProps = {
  bundle: FeedBundle & { memberOnly?: boolean | undefined };
  /** 게시 경과 시간(모르면 빈 문자열) */
  time: string;
  /** 사진을 감싼 요소(두 손가락 확대, usePhotoPinchZoom) */
  photosRef: (_element: HTMLDivElement | null) => void;
} & (
  | {
      /** 받는 중 미리 그림: 누를 수 없게 inert, `partial`(격자 칸)이면 날짜 줄 자리표시 */
      preview: { partial: boolean };
      actions?: undefined;
    }
  | {
      preview?: undefined;
      actions: { openBunch: () => void; openMembers: () => void; openPlaces: () => void };
    }
);

/**
 * 번들 상세 윗부분(번치 정보 → 제목·위치·날짜 → 사진). 받는 중과 받은 뒤가 같은 노드를 이어 씀
 * 따로 그리면 받는 순간 사진 칸이 새로 생겨, 피드 카드 hero 도중 디코딩 전 칸이 하얗게 빔(#732)
 */
export function BundleDetailTop({
  bundle,
  time,
  photosRef,
  preview,
  actions,
}: BundleDetailTopProps) {
  const partial = preview?.partial ?? false;
  return (
    // 받는 중에는 제목도 inert 안: 화면 진입 초점(RouteFocus)이 건너뛰고 inert가 빠지면 제목으로 감
    <div inert={preview ? true : undefined}>
      <BundleAuthorInfo
        bunchName={bundle.bunch.name}
        imageSrc={bundle.bunch.imageSrc}
        time={time}
        onBunchClick={actions?.openBunch ?? noop}
        members={hideLeftMemberImages(bundle.members)}
        onMembers={actions?.openMembers ?? noop}
        className="px-padding-p8 py-s4"
      />
      <BundleInfo
        title={bundle.title}
        titleAs="h1"
        location={bundle.location}
        onLocationClick={actions?.openPlaces ?? noop}
        date={bundle.date}
        memberOnly={bundle.memberOnly}
        className={
          partial ? 'pt-padding-p8 px-padding-p8' : 'pt-padding-p8 pb-padding-p5 px-padding-p8'
        }
      />
      {partial ? (
        // 칸에는 장소·날짜가 없어 BundleInfo 위치·날짜 두 줄 자리를 회색으로 잡음(한 줄만 잡으면 위치가 있는 번들에서 다 받은 뒤 사진이 한 줄 밀림)
        <div aria-hidden="true" className="px-padding-p8 pb-padding-p5 pt-s5 gap-s3 flex flex-col">
          <span className="typography-body-3-regular flex h-lh items-center">
            <Skeleton className="h-4 w-40" />
          </span>
          <span className="typography-body-3-regular flex h-lh items-center">
            <Skeleton className="h-4 w-32" />
          </span>
        </div>
      ) : null}
      {/* 피드 카드 사진이 이 첫 사진 자리로 옮겨 옴(AppTransitions의 피드 → 상세 hero) */}
      <div ref={photosRef}>
        <BundlePhoto variant="detail" photos={bundle.photos} heroKey={bundleHeroKey(bundle.id)} />
      </div>
    </div>
  );
}
