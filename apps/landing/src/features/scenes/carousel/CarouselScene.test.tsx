import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { STRIP_STEP } from './cardStrip';
import { CarouselScene } from './CarouselScene';

const renderAt = (initialStep: number) => {
  let step = initialStep;
  const { container } = render(<CarouselScene layout="desktop" getStep={() => step} />);
  return {
    moveTo: (next: number) => {
      step = next;
    },
    getPlainCards: () =>
      [...container.querySelectorAll<HTMLElement>('.overflow-hidden')].filter(
        ({ style }) => style.transform !== '',
      ),
  };
};

// 테스트 환경에는 WebGL이 없어 휘지 않는 카드로 대체됨
describe('WebGL을 쓸 수 없는 기기의 캐러셀', () => {
  it('첫 화면에서는 사진을 받지 않는다', async () => {
    renderAt(0);
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(document.querySelector('img')).not.toBeInTheDocument();
  });

  it('카드가 나올 차례가 되기 전에는 01 위에 보이지 않고, 차례가 되면 나타난다', async () => {
    const { moveTo, getPlainCards } = renderAt(1.5);
    await waitFor(() => expect(getPlainCards().length).toBeGreaterThan(0), { timeout: 10_000 });

    expect(screen.getByRole('img', { hidden: true, name: /번치 피드 화면/ })).toBeInTheDocument();
    expect(getPlainCards().every(({ style }) => style.opacity === '0')).toBe(true);

    moveTo(STRIP_STEP.end);
    await waitFor(() =>
      expect(getPlainCards().some(({ style }) => style.opacity === '1')).toBe(true),
    );
  });
});
