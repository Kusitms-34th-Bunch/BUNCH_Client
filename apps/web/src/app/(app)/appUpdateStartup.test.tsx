import { act, render, screen } from '@testing-library/react';
import { http } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { AppUpdateDialog } from '@/features/app-update/components';
import { AuthGate } from '@/features/auth/components/AuthGate';
import { ok } from '@/mocks/lib/envelope';
import { server } from '@/mocks/server';
import { createQueryWrapper } from '@/shared/query/testing';

// 쉘 연결(bridge)만 흉내 내고 AuthGate·업데이트 대화상자·스플래시 대기 표시는 실제 코드로 연결(#637)
// 스플래시를 걷는 신호(appReady)가 갈 때 업데이트 덮개가 이미 그려져 있는지 기록
const shell = vi.hoisted(() => ({
  overlayAtSignal: [] as boolean[],
  // 첫 화면이 다 준비된 뒤에 답하도록 테스트가 직접 풂(판정이 끝나는 순간 AuthGate가 바로 신호를 보내는 순서)
  waiting: [] as Array<() => void>,
  answer: () => shell.waiting.splice(0).forEach((resolve) => resolve()),
  getAppVersion: vi.fn(
    () =>
      new Promise((resolve) => {
        shell.waiting.push(() => resolve({ version: '1.0.0', build: '1' }));
      }),
  ),
}));
vi.mock('@/shared/bridge/client', () => ({
  isNativeShell: () => true,
  isHandedOffToNativeTabs: () => false,
  nativeShellTab: () => null,
  hasNativeMethod: (method: string) => method === 'getAppVersion',
  appBridge: {
    getAppVersion: shell.getAppVersion,
    appReady: vi.fn(() => {
      shell.overlayAtSignal.push(
        document.querySelector('.fixed.inset-0.bg-surface-primary') !== null,
      );
      return Promise.resolve();
    }),
  },
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/bunch',
}));

describe('앱 시작 업데이트 판정과 스플래시(#637)', () => {
  it('업데이트가 필요한 앱은 덮개가 그려진 뒤에 스플래시를 걷는 신호를 한 번 보낸다', async () => {
    server.use(
      http.get('/api/members/me/onboarding', () =>
        ok({ memberId: 1, signupStatus: 'COMPLETED', termsAccepted: true, defaultBunchId: 7 }),
      ),
      // 서버 확인은 답하지 않음(시작 판정만으로 막는지)
      http.get('*/api/app-version', () => new Promise(() => {})),
    );
    render(
      <>
        <AuthGate
          destinations={{
            bunchHome: '/bunch',
            bunchStart: '/onboarding',
            inviteEntry: '/onboarding/join/enter',
          }}
        >
          <p>보호된 화면</p>
        </AuthGate>
        <AppUpdateDialog />
      </>,
      { wrapper: createQueryWrapper() },
    );

    expect(await screen.findByText('보호된 화면')).toBeTruthy();
    expect(shell.overlayAtSignal).toEqual([]);
    await act(async () => {
      shell.answer();
      await Promise.resolve();
    });

    expect(await screen.findByRole('alertdialog', { name: '업데이트가 필요해요' })).toBeTruthy();
    await vi.waitFor(() => expect(shell.overlayAtSignal).toHaveLength(1));
    expect(shell.overlayAtSignal).toEqual([true]);
  });
});
