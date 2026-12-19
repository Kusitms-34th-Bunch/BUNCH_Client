import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import LandingPage from './page';

describe('랜딩 첫 화면', () => {
  it('서비스 이름을 페이지 제목으로 보여 준다', () => {
    render(<LandingPage />);

    expect(screen.getByRole('main')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'BUNCH' })).toBeInTheDocument();
  });
});
