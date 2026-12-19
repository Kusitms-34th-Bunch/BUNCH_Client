import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { LoginPage } from './LoginPage';

const navigate = vi.fn(() => Promise.resolve());
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  useRouter: () => ({ loadRouteChunk: vi.fn(), routesById: {} }),
}));
vi.mock('@/features/auth/components/LoginForm', () => ({
  LoginForm: ({ onSuccess }: { onSuccess: () => void }) => (
    <button type="button" onClick={onSuccess}>
      로그인
    </button>
  ),
}));

it('로그인하면 이전 팀원의 피드백 참여를 지우고 신고 화면으로 간다', () => {
  localStorage.setItem('bunch-feedback-session', '{}');
  localStorage.setItem('impakers-debug-user', '{}');
  render(<LoginPage />);

  fireEvent.click(screen.getByRole('button', { name: '로그인' }));

  expect(localStorage.getItem('bunch-feedback-session')).toBeNull();
  expect(localStorage.getItem('impakers-debug-user')).toBeNull();
  expect(navigate).toHaveBeenCalledWith({ to: '/reports', replace: true });
});
