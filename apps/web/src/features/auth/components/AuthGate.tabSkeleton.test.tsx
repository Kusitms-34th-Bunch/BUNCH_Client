import { render, screen } from '@testing-library/react';
import { delay, http } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ok } from '@/mocks/lib/envelope';
import { server } from '@/mocks/server';
import { createQueryWrapper } from '@/shared/query/testing';
import { AuthGate } from './AuthGate';

const navigation = vi.hoisted(() => ({ pathname: '/feed' }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => navigation.pathname,
}));

const DESTINATIONS = {
  bunchHome: '/bunch',
  bunchStart: '/onboarding',
  inviteEntry: '/onboarding/join/enter',
};

const renderGate = () =>
  render(
    <AuthGate
      destinations={DESTINATIONS}
      pendingSkeleton={{ paths: ['/feed', '/my'], element: <p>탭 스켈레톤</p> }}
    >
      <p>보호된 화면</p>
    </AuthGate>,
    { wrapper: createQueryWrapper() },
  );

describe('AuthGate 탭 스켈레톤(#664)', () => {
  beforeEach(() => {
    window.localStorage.setItem('bunch:intro-seen', '1');
    // 로그인 확인이 끝나지 않은 상태를 보려고 응답을 늦춤
    server.use(
      http.get('/api/members/me/onboarding', async () => {
        await delay('infinite');
        return ok({});
      }),
    );
  });

  it('탭 첫 화면은 로그인 확인 중에 누를 수 없는 스켈레톤과 쉘이 읽는 표식을 그린다', () => {
    navigation.pathname = '/feed';
    renderGate();

    const skeleton = screen.getByText('탭 스켈레톤');
    const marker = skeleton.closest('[data-tab-skeleton]');
    expect(marker).not.toBeNull();
    expect(marker).toHaveAttribute('inert');
    expect(screen.queryByText('보호된 화면')).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('로그인 상태를 확인하는 중이에요');
  });

  it('탭 첫 화면이 아니면 지금처럼 스켈레톤 없이 기다린다', () => {
    navigation.pathname = '/bunch/members';
    renderGate();

    expect(screen.queryByText('탭 스켈레톤')).toBeNull();
    expect(document.querySelector('[data-tab-skeleton]')).toBeNull();
  });
});
