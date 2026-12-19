import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LandingHeader } from './LandingHeader';

const MAX_SCROLL = 1000;

const scrollTo = (y: number) => {
  Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
  fireEvent.scroll(window);
};

const getState = () => screen.getByRole('banner').dataset.state;

describe('랜딩 헤더', () => {
  beforeEach(() => {
    vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockReturnValue(
      window.innerHeight + MAX_SCROLL,
    );
  });

  afterEach(() => {
    scrollTo(0);
    vi.restoreAllMocks();
  });

  it('App Store 버튼이 한국 스토어의 번치로 이동한다', () => {
    render(<LandingHeader />);

    expect(screen.getByRole('link', { name: 'App Store에서 받기' })).toHaveAttribute(
      'href',
      'https://apps.apple.com/kr/app/%EB%B2%88%EC%B9%98-bunch/id6834488511',
    );
  });

  it('맨 위에서는 배경 없이, 내리면 숨고, 12px 넘게 올리면 배경과 함께 보인다', () => {
    render(<LandingHeader />);
    expect(getState()).toBe('top');

    scrollTo(100);
    expect(getState()).toBe('hidden');

    scrollTo(95);
    expect(getState()).toBe('hidden');

    scrollTo(85);
    expect(getState()).toBe('scrolled');

    scrollTo(0);
    expect(getState()).toBe('top');
  });

  it('조금만 내린 동안에는 배경이 생기지 않는다', () => {
    render(<LandingHeader />);

    scrollTo(10);
    expect(getState()).toBe('top');
  });

  it('새로고침으로 중간에서 시작하면 숨은 채로 시작한다', () => {
    scrollTo(500);
    render(<LandingHeader />);

    expect(getState()).toBe('hidden');
  });

  it('맨 아래를 넘겼다가 튕겨 돌아와도 나타나지 않는다', () => {
    render(<LandingHeader />);
    scrollTo(MAX_SCROLL);
    scrollTo(MAX_SCROLL + 80);
    scrollTo(MAX_SCROLL);

    expect(getState()).toBe('hidden');
  });
});
