import { act, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import LandingPage from './page';

/** 동작 줄이기 설정을 흉내 내고, 설정을 바꾸는 함수를 반환 */
const mockReducedMotion = (initial: boolean) => {
  let isReduced = initial;
  const listeners = new Set<() => void>();

  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query) =>
      ({
        get matches() {
          return isReduced && query.includes('prefers-reduced-motion');
        },
        media: query,
        addEventListener: (_: string, listener: () => void) => listeners.add(listener),
        removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
        addListener: vi.fn(),
        removeListener: vi.fn(),
      }) as unknown as MediaQueryList,
  );

  return (next: boolean) => {
    isReduced = next;
    listeners.forEach((listener) => listener());
  };
};

describe('랜딩 첫 화면', () => {
  afterEach(() => vi.restoreAllMocks());

  it('스크립트가 실행되기 전에도 서비스 이름과 소개가 있다', () => {
    const html = renderToString(<LandingPage />);

    expect(html).toContain('<h1');
    expect(html).toContain('함께한 순간이 모이는 곳');
    expect(html).not.toContain('data-intro="cell"');
  });

  it('서비스 이름을 페이지 제목으로 보여 주고 그리드를 준비한다', () => {
    mockReducedMotion(false);
    const { container } = render(<LandingPage />);

    expect(screen.getByRole('heading', { level: 1, name: 'bunch' })).toBeInTheDocument();
    expect(container.querySelector('[data-intro="cell"]')).toBeInTheDocument();
  });

  it('동작 줄이기에서는 스크롤로 움직이지 않는 화면을 보인다', () => {
    mockReducedMotion(true);
    const { container } = render(<LandingPage />);

    expect(screen.getByText('함께한 순간이 모이는 곳')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /번치 피드 화면/ })).toBeInTheDocument();
    expect(container.querySelector('[data-intro="cell"]')).not.toBeInTheDocument();
    expect(container.querySelector('canvas')).not.toBeInTheDocument();
  });

  it('보는 도중 동작 줄이기를 켜면 스크롤 모션이 남긴 스타일을 지운다', () => {
    const changeReducedMotion = mockReducedMotion(false);
    const { container } = render(<LandingPage />);
    const logo = container.querySelector<HTMLElement>('[data-intro="logo"]');
    expect(logo?.style.opacity).toBe('1');

    act(() => changeReducedMotion(true));

    expect(logo?.style.opacity).toBe('');
    expect(container.querySelector('[data-intro="cell"]')).not.toBeInTheDocument();
  });
});
