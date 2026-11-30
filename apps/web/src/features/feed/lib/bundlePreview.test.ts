import { describe, expect, it } from 'vitest';
import type { FeedBundle } from './types';
import { placeholderCover, withCoverPlaceholder } from './bundlePreview';

const previewOf = (
  photo: FeedBundle['photos'][number],
  partial: boolean,
  savedAt = Date.now(),
) => ({
  partial,
  savedAt,
  bundle: { photos: [photo] } as FeedBundle,
});

// 진입 때 표지를 고르고 상세에 깔기
const apply = <T extends { photos: FeedBundle['photos'] }>(
  bundle: T,
  preview: ReturnType<typeof previewOf> | undefined,
): T => withCoverPlaceholder(bundle, placeholderCover(preview));

describe('withCoverPlaceholder', () => {
  const bundle = {
    photos: [
      { id: '7', src: 'detail-signed.jpg' },
      { id: '8', src: 'b.jpg' },
    ],
  };

  it('피드 카드 표지가 상세 첫 사진과 같은 사진(id)이고 주소만 다르면 표지를 대체 이미지로 둔다', () => {
    const preview = previewOf({ id: '7', src: 'card-signed.jpg' }, false);
    expect(apply(bundle, preview).photos).toEqual([
      { id: '7', src: 'detail-signed.jpg', placeholderSrc: 'card-signed.jpg' },
      { id: '8', src: 'b.jpg' },
    ]);
  });

  it('피드 카드 표지가 다른 사진이거나 id를 모르면 깔지 않는다(수정으로 표지가 바뀐 경우)', () => {
    expect(apply(bundle, previewOf({ id: '9', src: 'old.jpg' }, false))).toBe(bundle);
    expect(apply(bundle, previewOf({ src: 'old.jpg' }, false))).toBe(bundle);
  });

  it('격자 칸으로 연 상세는 사진 id 없이도 방금 누른 칸의 표지를 깐다', () => {
    const grid = 'https://cdn.example/grid-signed.jpg';
    expect(apply(bundle, previewOf({ src: grid }, true)).photos[0]).toEqual({
      id: '7',
      src: 'detail-signed.jpg',
      placeholderSrc: grid,
    });
  });

  it('격자 칸을 누른 지 오래됐거나(뒤로 가기·알림·수정 뒤 재진입) 표지가 기본 이미지면 깔지 않는다', () => {
    const stale = previewOf({ src: 'https://cdn.example/grid.jpg' }, true, Date.now() - 6000);
    expect(apply(bundle, stale)).toBe(bundle);
    const fallback = previewOf({ src: '/images/bunch/default.png' }, true);
    expect(apply(bundle, fallback)).toBe(bundle);
  });

  it('주소가 같거나 미리 보기가 없거나 사진이 없으면 그대로 둔다', () => {
    expect(apply(bundle, previewOf({ id: '7', src: 'detail-signed.jpg' }, false))).toBe(bundle);
    expect(apply(bundle, undefined)).toBe(bundle);
    const empty = { photos: [] };
    expect(apply(empty, previewOf({ src: 'grid.jpg' }, true))).toBe(empty);
  });
});
