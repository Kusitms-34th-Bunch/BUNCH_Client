import type { QueryClient } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { server } from '@/mocks/server';
import { shouldReportApiError } from '@/shared/lib/reportApiError';
import { createQueryWrapper, createTestQueryClient } from '@/shared/query/testing';
import { appUpdateKeys } from '../queries/keys';
import { AppUpdateDialog, UPDATE_CHECK_WAIT_MS } from './AppUpdateDialog';

const shell = vi.hoisted(() => ({
  inShell: true,
  hasVersion: true,
  // 기본은 최소 버전 이상(시작 판정이 막지 않음), 서버 답으로 막는지 봄
  getAppVersion: vi.fn(() => Promise.resolve({ version: '9.0.0', build: '7' })),
}));
vi.mock('@/shared/bridge/client', () => ({
  isNativeShell: () => shell.inShell,
  hasNativeMethod: () => shell.hasVersion,
  appBridge: { getAppVersion: shell.getAppVersion },
}));
// 스플래시를 붙잡는 표시와 준비 신호는 호출만 기록(모듈 상태가 테스트 사이에 남지 않게)
const startup = vi.hoisted(() => ({
  notifyAppReady: vi.fn(),
  updateCheckGate: { begin: vi.fn(), done: vi.fn() },
}));
vi.mock('@/shared/bridge/appReady', () => startup);

const respond = (updateRequired: boolean, seen: URLSearchParams[] = []) =>
  server.use(
    http.get('*/api/app-version', ({ request }) => {
      seen.push(new URL(request.url).searchParams);
      return HttpResponse.json({ updateRequired });
    }),
  );

const renderDialog = () => {
  const client = createTestQueryClient();
  render(<AppUpdateDialog />, { wrapper: createQueryWrapper(client) });
  return client;
};

// 조회가 성공·오류로 끝날 때까지(모달을 잘못 여는 회귀를 놓치지 않게)
const settled = async (client: QueryClient) => {
  await vi.waitFor(() =>
    expect(client.getQueryState(appUpdateKeys.required())?.status).not.toBe('pending'),
  );
  return client.getQueryState(appUpdateKeys.required());
};

describe('AppUpdateDialog', () => {
  afterEach(() => {
    shell.inShell = true;
    shell.hasVersion = true;
    vi.clearAllMocks();
    vi.useRealTimers();
    // 테스트가 중간에 실패해도 바꾼 쉘 응답이 다음 테스트로 새지 않게
    shell.getAppVersion.mockReset();
  });

  it('쉘 버전을 보내고 업데이트가 필요하면 닫을 수 없는 모달을 띄운다', async () => {
    const seen: URLSearchParams[] = [];
    respond(true, seen);
    renderDialog();

    const dialog = await screen.findByRole('alertdialog', { name: '업데이트가 필요해요' });
    expect(seen[0]?.toString()).toBe('version=9.0.0&build=7');
    const update = screen.getByRole('button', { name: '업데이트' });
    expect(screen.getAllByRole('button')).toHaveLength(1);
    await vi.waitFor(() => expect(update).toHaveFocus());

    await userEvent.keyboard('{Escape}');
    await userEvent.tab();
    expect(dialog).toBeInTheDocument();
    expect(update).toHaveFocus();

    const assign = vi.fn();
    vi.stubGlobal('location', { ...window.location, assign });
    await userEvent.click(update);
    expect(assign).toHaveBeenCalledWith('https://apps.apple.com/app/id6834488511');
    vi.unstubAllGlobals();
  });

  it('앱 시작 때 확인을 시작하고, 업데이트가 필요하면 화면을 덮고 바로 스플래시를 걷는다(#637)', async () => {
    respond(true);
    renderDialog();
    expect(startup.updateCheckGate.begin).toHaveBeenCalledTimes(1);

    await screen.findByRole('alertdialog');
    expect(startup.updateCheckGate.done).toHaveBeenCalled();
    expect(startup.notifyAppReady).toHaveBeenCalledTimes(1);
    expect(document.querySelector('.fixed.inset-0.bg-surface-primary')).not.toBeNull();
  });

  it('업데이트가 필요 없으면 덮지도, 직접 스플래시를 걷지도 않는다(첫 화면이 걷음)', async () => {
    respond(false);
    await settled(renderDialog());
    await vi.waitFor(() => expect(startup.updateCheckGate.done).toHaveBeenCalled());
    expect(startup.notifyAppReady).not.toHaveBeenCalled();
    expect(document.querySelector('.fixed.inset-0.bg-surface-primary')).toBeNull();
  });

  it('시작 때는 서버를 기다리지 않고 쉘 버전과 최소 버전으로 바로 판정한다', async () => {
    shell.getAppVersion.mockResolvedValue({ version: '1.0.0', build: '7' });
    // 서버는 답하지 않음
    server.use(http.get('*/api/app-version', () => new Promise(() => {})));
    renderDialog();
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
    expect(startup.updateCheckGate.done).toHaveBeenCalled();
    expect(startup.notifyAppReady).toHaveBeenCalled();
  });

  it('연 뒤 받은 서버 답이 「괜찮음」이면 시작 판정이 막았어도 푼다(최소 버전을 내린 배포)', async () => {
    shell.getAppVersion.mockResolvedValue({ version: '1.0.0', build: '7' });
    respond(false);
    const state = await settled(renderDialog());
    expect(state?.data).toBe(false);
    await vi.waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
  });

  it('서버 확인이 실패하면 시작 판정을 유지한다', async () => {
    shell.getAppVersion.mockResolvedValue({ version: '1.0.0', build: '7' });
    server.use(http.get('*/api/app-version', () => HttpResponse.error()));
    const state = await settled(renderDialog());
    expect(state?.status).toBe('error');
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  });

  it('연 뒤 재조회가 실패하면 캐시된 이전 「괜찮음」으로 풀지 않는다', async () => {
    shell.getAppVersion.mockResolvedValue({ version: '1.0.0', build: '7' });
    server.use(http.get('*/api/app-version', () => HttpResponse.error()));
    const client = createTestQueryClient();
    // 같은 세션에서 열기 전에 받아 둔 답(이전 기준). 30분이 지나 열 때 다시 물음
    client.setQueryData(appUpdateKeys.required(), false, {
      updatedAt: Date.now() - 31 * 60 * 1000,
    });
    render(<AppUpdateDialog />, { wrapper: createQueryWrapper(client) });
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
    // 이전 데이터가 있으면 실패해도 status는 success로 남아 실패 횟수로 확인
    await vi.waitFor(() =>
      expect(client.getQueryState(appUpdateKeys.required())?.errorUpdateCount).toBe(1),
    );
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  });

  it('이전 쉘은 쉘에 묻지 않고 바로 막는다', async () => {
    shell.hasVersion = false;
    server.use(http.get('*/api/app-version', () => new Promise(() => {})));
    renderDialog();
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
    expect(shell.getAppVersion).not.toHaveBeenCalled();
  });

  it('쉘이 답하지 않아도 상한(2.5초)이 지나면 기다림을 풀어 막지 않는다', () => {
    vi.useFakeTimers();
    shell.getAppVersion.mockReturnValue(new Promise(() => {}) as never);
    renderDialog();
    expect(startup.updateCheckGate.done).not.toHaveBeenCalled();
    vi.advanceTimersByTime(UPDATE_CHECK_WAIT_MS);
    expect(startup.updateCheckGate.done).toHaveBeenCalled();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('브라우저에서는 기다리지 않는다', () => {
    shell.inShell = false;
    renderDialog();
    expect(startup.updateCheckGate.begin).not.toHaveBeenCalled();
    expect(startup.updateCheckGate.done).toHaveBeenCalled();
  });

  it('getAppVersion이 없는 이전 쉘은 legacy로 묻는다', async () => {
    shell.hasVersion = false;
    const seen: URLSearchParams[] = [];
    respond(true, seen);
    renderDialog();

    await screen.findByRole('alertdialog');
    expect(seen[0]?.toString()).toBe('version=legacy');
  });

  it('업데이트가 필요 없으면 모달을 띄우지 않는다', async () => {
    respond(false);
    const state = await settled(renderDialog());
    expect(state?.status).toBe('success');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('확인 요청이 실패하면 막지 않는다', async () => {
    server.use(http.get('*/api/app-version', () => HttpResponse.error()));
    const state = await settled(renderDialog());
    expect(state?.status).toBe('error');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('쉘이 버전을 주지 못하면(시간 초과) 묻지 않고 막지 않으며, 성공으로 캐시하지 않고 보고에서 뺀다', async () => {
    // 시작 판정과 서버 확인이 각각 물으므로 두 번 모두 답하지 못함
    shell.getAppVersion.mockResolvedValue(undefined as never);
    const seen: URLSearchParams[] = [];
    respond(true, seen);
    const state = await settled(renderDialog());
    expect(seen).toHaveLength(0);
    expect(state?.status).toBe('error');
    expect(shouldReportApiError(state?.error)).toBe(false);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('브라우저에서는 묻지 않는다', () => {
    shell.inShell = false;
    const seen: URLSearchParams[] = [];
    respond(true, seen);
    renderDialog();
    expect(seen).toHaveLength(0);
  });
});
