import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AdPhotoCard } from './AdPhotoCard';

const base = {
  title: '플로디스튜디오',
  imageSrc: 'ad.jpg',
  tagline: '여기서 뭉쳐봐요!',
  description: '도자기 원데이 클래스',
  location: '서울숲역 도보 7분',
  tags: ['최대 4인', '예약 가능'],
};

describe('AdPhotoCard', () => {
  it('배지·홍보 문구·장소 정보와 태그를 보여 주고, 콕하기·더보기를 각각 알린다', async () => {
    const onPick = vi.fn();
    const onMore = vi.fn();
    render(<AdPhotoCard {...base} picked={false} onPick={onPick} onMore={onMore} />);
    const card = screen.getByRole('article', { name: '광고 플로디스튜디오' });

    expect(within(card).getByText('BUNCH SPOT')).toBeTruthy();
    expect(within(card).getByRole('heading', { name: '플로디스튜디오' })).toBeTruthy();
    expect(within(card).getByText('위치', { exact: false })).toBeTruthy();
    expect(
      within(card)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['최대 4인', '예약 가능']);

    const pick = within(card).getByRole('button', { name: '콕하기' });
    expect(document.getElementById(pick.getAttribute('aria-describedby') ?? '')?.textContent).toBe(
      '플로디스튜디오',
    );
    await userEvent.click(pick);
    await userEvent.click(within(card).getByRole('button', { name: '플로디스튜디오 광고 더보기' }));
    expect(onPick).toHaveBeenCalledTimes(1);
    expect(onMore).toHaveBeenCalledTimes(1);
  });

  it('link를 주면 사진 영역이 그 링크(이름·새 탭·누름 알림), 없으면 링크가 없다', async () => {
    const onClick = vi.fn((event?: unknown) => event);
    const { rerender } = render(
      <AdPhotoCard
        {...base}
        picked={false}
        onPick={vi.fn()}
        onMore={vi.fn()}
        link={{
          href: 'https://flody.studio',
          target: '_blank',
          label: '플로디스튜디오 링크 열기',
          onClick,
        }}
      />,
    );
    const link = screen.getByRole('link', { name: '플로디스튜디오 링크 열기' });
    expect(link.getAttribute('href')).toBe('https://flody.studio');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    link.addEventListener('click', (event) => event.preventDefault());
    await userEvent.click(link);
    expect(onClick).toHaveBeenCalledTimes(1);

    rerender(<AdPhotoCard {...base} picked={false} onPick={vi.fn()} onMore={vi.fn()} />);
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('담긴 장소는 「콕 했어요」', () => {
    render(<AdPhotoCard {...base} picked onPick={() => {}} onMore={() => {}} />);

    expect(screen.getByRole('button', { name: '콕 했어요' })).toBeTruthy();
  });

  it('사진이 없으면 사진 없이 글자만 그린다(어드민 등록 미리보기의 빈 카드)', () => {
    const { imageSrc: _, ...withoutImage } = base;
    const { container } = render(
      <AdPhotoCard {...withoutImage} picked={false} onPick={() => {}} onMore={() => {}} />,
    );

    expect(container.querySelector('img[src]:not([src=""])')).toBeNull();
    expect(screen.getByRole('heading', { name: '플로디스튜디오' })).toBeTruthy();
  });

  it('숨김으로 바뀌면 같은 알림 영역에 안내를 채우고, 사진·버튼은 없으며 초점을 받을 수 있다', () => {
    const { rerender } = render(
      <AdPhotoCard {...base} picked={false} onPick={() => {}} onMore={() => {}} />,
    );
    const status = screen.getByRole('status');
    expect(status.textContent).toBe('');

    rerender(<AdPhotoCard state="hidden" title="플로디스튜디오" />);
    const card = screen.getByRole('article', { name: '광고 플로디스튜디오' });

    expect(screen.getByRole('status')).toBe(status);
    expect(card.tabIndex).toBe(-1);

    expect(within(card).getByRole('status').textContent).toBe('장소를 숨김 처리 했어요');
    expect(within(card).queryByRole('button')).toBeNull();
    expect(within(card).queryByRole('img')).toBeNull();
  });
});
