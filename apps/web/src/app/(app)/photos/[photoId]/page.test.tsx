import { describe, expect, it, vi } from 'vitest';
import PhotoDetailPage, { metadata } from './page';

vi.mock('@/features/photo-box/components', () => ({ PhotoDetail: () => null }));

const render = async (photoId: string, member?: string | string[]) => {
  const element = await PhotoDetailPage({
    params: Promise.resolve({ photoId }),
    searchParams: Promise.resolve(member === undefined ? {} : { member }),
  });
  const { children } = element.props as {
    children: { props: { photoId: string | undefined; memberId: string | undefined } };
  };
  return children.props;
};

describe('/photos/[photoId] page', () => {
  it('전환 경계를 사진 상세 id로 지정한다', async () => {
    const element = await PhotoDetailPage({
      params: Promise.resolve({ photoId: 'photo-12' }),
      searchParams: Promise.resolve({}),
    });
    expect(element.props).toMatchObject({ 'data-ssgoi-transition': '/photos/detail' });
  });

  it('형식이 맞는 id는 그대로 화면에 넘긴다', async () => {
    expect((await render('photo-12')).photoId).toBe('photo-12');
  });

  it('형식이 틀린 id는 undefined로 바꿔 넘긴다', async () => {
    expect((await render('../secret')).photoId).toBeUndefined();
    expect((await render('x'.repeat(65))).photoId).toBeUndefined();
  });

  it('사진함에서 고른 멤버(?member=)를 넘기고 여러 개면 넘기지 않는다', async () => {
    expect((await render('photo-12', '7')).memberId).toBe('7');
    expect((await render('photo-12')).memberId).toBeUndefined();
    expect((await render('photo-12', ['7', '8'])).memberId).toBeUndefined();
  });

  it('검색에서 제외한다', () => {
    expect(metadata.robots).toEqual({ index: false });
  });
});
