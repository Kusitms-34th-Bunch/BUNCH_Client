import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import type { PhotoBoxPhoto } from '@/shared/lib/photos/types';
import { PhotoCell } from './PhotoCell';

const photo = (src: string): PhotoBoxPhoto => ({
  id: '1',
  src,
  alt: '사진 1',
  takenAt: null,
  uploadedAt: '2026-11-27T00:00:00Z',
  uploaderIds: [],
  usedInDraftBundle: false,
  status: 'ready',
});

it('불러오지 못한 사진은 자리표시로 바꾸고, 새 주소를 받으면 다시 그리며 그 주소도 실패하면 다시 자리표시(#587)', () => {
  const { container, rerender } = render(<PhotoCell photo={photo('/expired.jpg')} />);
  const thumbnail = () => container.querySelector('img:not([aria-hidden])');
  fireEvent.error(thumbnail()!);
  expect(screen.getByRole('img', { name: '불러오지 못한 사진' })).toBeTruthy();
  expect(container.querySelector('img')).toBeNull();

  rerender(<PhotoCell photo={photo('/fresh.jpg')} />);
  expect(thumbnail()?.getAttribute('src')).toBe('/fresh.jpg');

  // 새 주소도 실패하면 다시 자리표시(img가 없어 더 시도하지 않음)
  fireEvent.error(thumbnail()!);
  expect(container.querySelector('img')).toBeNull();
});

it('hero로 사진이 칸을 떠난 동안 같은 사진 대신 회색 빈 자리가 보이게 뒤에 깐다', () => {
  const { container } = render(<PhotoCell photo={photo('/a.jpg')} />);
  // 같은 사진을 깔면 날아가는 사진과 두 장으로 보였음
  expect(container.querySelectorAll('img')).toHaveLength(1);
  const backing = container.querySelector('span[aria-hidden="true"].-z-10');
  expect(backing?.className).toContain('bg-surface-tertiary');
});
