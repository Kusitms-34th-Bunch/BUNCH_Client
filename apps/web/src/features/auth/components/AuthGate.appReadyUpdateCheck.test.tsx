import { act, render, screen } from '@testing-library/react';
import { http } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { ok } from '@/mocks/lib/envelope';
import { server } from '@/mocks/server';
import { updateCheckGate } from '@/shared/bridge/appReady';
import { createQueryWrapper } from '@/shared/query/testing';
import { AuthGate } from './AuthGate';

// 한 번만 보내는 기록·업데이트 확인 상태가 모듈에 남아 파일을 나눔
const shell = vi.hoisted(() => ({ appReady: vi.fn(() => Promise.resolve()) }));
vi.mock('@/shared/bridge/client', () => ({
  isNativeShell: () => true,
  isHandedOffToNativeTabs: () => false,
  nativeShellTab: () => null,
  appBridge: { appReady: shell.appReady },
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/bunch',
}));

describe('AuthGate 앱 쉘 준비 알림(업데이트 확인, #637)', () => {
  it('도착 화면이 준비돼도 업데이트 확인이 끝날 때까지 기다렸다가 한 번 알린다', async () => {
    server.use(
      http.get('/api/members/me/onboarding', () =>
        ok({ memberId: 1, signupStatus: 'COMPLETED', termsAccepted: true, defaultBunchId: 7 }),
      ),
    );
    updateCheckGate.begin();
    render(
      <AuthGate
        destinations={{
          bunchHome: '/bunch',
          bunchStart: '/onboarding',
          inviteEntry: '/onboarding/join/enter',
        }}
      >
        <p>보호된 화면</p>
      </AuthGate>,
      { wrapper: createQueryWrapper() },
    );

    expect(await screen.findByText('보호된 화면')).toBeTruthy();
    expect(shell.appReady).not.toHaveBeenCalled();

    act(() => updateCheckGate.done());
    expect(shell.appReady).toHaveBeenCalledTimes(1);
  });
});
