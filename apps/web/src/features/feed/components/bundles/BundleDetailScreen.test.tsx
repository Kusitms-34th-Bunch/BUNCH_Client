import { render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { describe, expect, it } from 'vitest';
import { getPageLoadingCount } from '@/shared/lib/navigation/pageLoadingState';
import type { FeedBundle, FeedBundleDetail } from '../../lib/types';
import { BundleDetailScreen } from './BundleDetailScreen';

const noop = () => {};

const bundle: FeedBundle = {
  id: '7',
  bunch: { id: '1', name: '우리 번치' },
  publishedAt: '2026-11-20T00:00:00Z',
  title: '가을 소풍',
  places: [],
  photos: [{ src: '/a.jpg', alt: '첫 사진' }],
  members: [],
  liked: false,
  likeCount: 0,
  commentCount: 0,
};

const detail: FeedBundleDetail = {
  ...bundle,
  photos: [{ src: '/a-original.jpg', alt: '첫 사진', placeholderSrc: '/a.jpg' }],
  memberOnly: false,
  canEdit: false,
  canDelete: false,
  canReport: true,
  memberComments: [],
};

const loading = (partial: boolean) => (
  <BundleDetailScreen
    onBack={noop}
    status={{
      kind: 'loading',
      titleRef: createRef(),
      onRetry: noop,
      preview: { bundle, partial, time: partial ? '' : '방금' },
    }}
  />
);

const loaded = (
  <BundleDetailScreen
    onBack={noop}
    bundle={detail}
    time="방금"
    commentCount={0}
    thread={{
      comments: [],
      moreRef: noop,
      loading: false,
      failed: false,
      retry: () => undefined,
      fetchingMore: false,
      moreFailed: false,
      moreFailures: 0,
      loadMore: () => undefined,
      canLoadMore: false,
    }}
    removing={false}
    noBunch={false}
    commentsDeferred
    commentsRef={createRef()}
    composerRef={createRef()}
    composer={{
      value: '',
      onValueChange: noop,
      onSubmit: noop,
      placeholder: '댓글',
      replyAuthor: null,
      onCancelReply: noop,
    }}
    announcement=""
    actions={{
      more: undefined,
      openBunch: noop,
      openMembers: noop,
      openPlaces: noop,
      like: noop,
      goToComments: noop,
      reply: noop,
      myCommentMore: noop,
      reportMore: noop,
      openProfile: noop,
    }}
  />
);

describe('BundleDetailScreen 받는 중 미리 그림', () => {
  it('피드 카드 데이터가 있으면 덮개 없이 제목·첫 사진을 먼저 그리고 누를 수 없게 막는다', () => {
    const { container } = render(loading(false));
    expect(screen.getByRole('status').textContent).toBe('번들을 불러오는 중이에요');
    expect(container.querySelector('[inert]')?.textContent).toContain('가을 소풍');
    expect(container.querySelector('img[src="/a.jpg"]')).not.toBeNull();
    expect(getPageLoadingCount()).toBe(0);
    // 사진 아래(한마디·좋아요·댓글)는 스켈레톤
    expect(container.querySelectorAll('[inert] ~ [aria-hidden="true"]')).toHaveLength(1);
  });

  it('격자 칸으로 열었으면(부분 데이터) 번치·제목·표지를 그리고 날짜 줄은 자리표시로 둔다', () => {
    const { container } = render(loading(true));
    expect(container.querySelector('[inert]')?.textContent).toContain('가을 소풍');
    expect(container.querySelector('img[src="/a.jpg"]')).not.toBeNull();
    expect(container.querySelectorAll('[aria-hidden="true"] .h-4.w-32')).toHaveLength(1);
  });

  it('다 받으면 같은 사진 칸·제목을 이어 쓰고 inert만 걷는다(hero 도중 칸이 새로 생겨 비지 않게, #732)', () => {
    const { container, rerender } = render(loading(false));
    const cell = container.querySelector('[data-hero-exit-key]');
    const image = cell?.querySelector('img');
    const title = screen.getByRole('heading', { hidden: true });

    rerender(loaded);

    expect(container.querySelector('[data-hero-exit-key]')).toBe(cell);
    expect(cell?.querySelector('img')).toBe(image);
    expect(image?.getAttribute('src')).toBe('/a-original.jpg');
    expect(screen.getByRole('heading', { name: '가을 소풍' })).toBe(title);
    expect(title.closest('[inert]')).toBeNull();
  });

  it('격자 칸으로 열었어도 다 받으면 자리표시만 빠지고 사진 칸은 이어 쓴다', () => {
    const { container, rerender } = render(loading(true));
    const cell = container.querySelector('[data-hero-exit-key]');

    rerender(loaded);

    expect(container.querySelector('[data-hero-exit-key]')).toBe(cell);
    // 윗부분(BundleDetailTop) 안에서만 확인: 댓글 스켈레톤에도 같은 줄이 있음
    expect(cell?.closest('main > *')?.querySelectorAll('.h-4.w-32')).toHaveLength(0);
  });
});
