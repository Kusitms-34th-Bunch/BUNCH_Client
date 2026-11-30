import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PhotoBoxEmpty } from './PhotoBoxEmpty';

describe('PhotoBoxEmpty', () => {
  it('번치·멤버 빈 상태 문구를 보이고, 카메라 그림은 낭독에서 빼며 플래시 점을 따로 둔다', () => {
    const { container, rerender } = render(<PhotoBoxEmpty reason="bunch" />);
    expect(screen.getByText('첫 번째 사진을 공유해 보세요')).toBeTruthy();
    const svg = container.querySelector('svg');
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    // 찰칵 때 혼자 반짝이는 플래시 점(48,28)
    expect(svg?.querySelector('rect[x="48"][y="28"]')).not.toBeNull();

    rerender(<PhotoBoxEmpty reason="member" />);
    expect(screen.getByText('첫 사진을 기다리고 있어요!')).toBeTruthy();
  });
});
