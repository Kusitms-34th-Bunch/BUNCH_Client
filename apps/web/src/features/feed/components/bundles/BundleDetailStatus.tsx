'use client';

import type { RefObject } from 'react';
import { Button } from '@app/design-system';
import { LoadingRipple } from '@/shared/components/loading/LoadingRipple';
import { FEED_MESSAGES as text } from '../../constants/messages';
import { BundleDetailSkeleton } from './BundleDetailSkeleton';

export type BundleDetailStatusProps = {
  kind: 'loading' | 'unavailable' | 'failed';
  /** 볼 수 없음·실패 안내의 제목(다시 시도 뒤 초점을 받는 곳) */
  titleRef: RefObject<HTMLHeadingElement | null>;
  onRetry: () => void;
  /** 말풍선 진입: 게시물 윗부분 대신 댓글 자리 로딩만(받은 뒤 댓글 위치로 넘어가 보이지 않게) */
  commentsEntry?: boolean | undefined;
};

/** 번들 상세 본문을 그릴 수 없을 때: 받는 중 스켈레톤, 볼 수 없음 안내, 실패와 다시 시도 */
export function BundleDetailStatus({
  kind,
  titleRef,
  onRetry,
  commentsEntry = false,
}: BundleDetailStatusProps) {
  if (kind === 'loading' && commentsEntry) {
    return (
      <>
        <p role="status" className="sr-only">
          {text.bundleLoading}
        </p>
        <div className="flex flex-1 items-center justify-center">
          <LoadingRipple />
        </div>
      </>
    );
  }
  // 가진 데이터 없이 들어왔으면(알림·공유 링크) 본문 전체 스켈레톤. 헤더(뒤로 가기)는 실제라 바로 누를 수 있음
  if (kind === 'loading') {
    return (
      <>
        <p role="status" className="sr-only">
          {text.bundleLoading}
        </p>
        <BundleDetailSkeleton />
      </>
    );
  }
  const failed = kind === 'failed';
  return (
    <div className="gap-s8 flex h-full flex-col items-center justify-center">
      {/* 알림은 감싼 요소에 두어 h1의 제목 의미를 지킴 */}
      <div role={failed ? 'alert' : undefined}>
        <h1 ref={titleRef} className="typography-body-2-regular text-text-quinary text-center">
          {failed ? text.actionFailed : text.bundleUnavailable}
        </h1>
      </div>
      {failed ? (
        // 누르면 받는 중 화면(스켈레톤)으로 바뀜. 데이터 없이 실패한 query는 다시 받으면 pending
        <Button variant="tertiary" size="md" onClick={onRetry}>
          {text.retry}
        </Button>
      ) : null}
    </div>
  );
}
