import { afterEach, describe, expect, it, vi } from 'vitest';

const shell = vi.hoisted(() => ({ appReady: vi.fn(() => Promise.resolve()) }));
const state = vi.hoisted(() => ({ handedOff: false }));
vi.mock('./client', () => ({
  isNativeShell: () => true,
  isHandedOffToNativeTabs: () => state.handedOff,
  nativeShellTab: () => 'bunch',
  appBridge: { appReady: shell.appReady },
}));

// 모듈 상태(한 번만 보냄·확인 상태)를 테스트마다 새로 시작
const load = async () => {
  vi.resetModules();
  return import('./appReady');
};

const setVisibility = (value: DocumentVisibilityState) =>
  Object.defineProperty(document, 'visibilityState', { configurable: true, value });

afterEach(() => {
  shell.appReady.mockClear();
  state.handedOff = false;
  setVisibility('visible');
  document.documentElement.removeAttribute('data-app-ready');
});

describe('notifyAppReady', () => {
  it('보낸 WebView의 탭과 함께 한 번만 알리고 문서에 준비 표시를 남긴다', async () => {
    const { notifyAppReady } = await load();
    expect(notifyAppReady()).toBe(true);
    expect(notifyAppReady()).toBe(true);
    expect(shell.appReady).toHaveBeenCalledTimes(1);
    expect(shell.appReady).toHaveBeenCalledWith('bunch');
    expect(document.documentElement.hasAttribute('data-app-ready')).toBe(true);
  });
});

describe('notifyAppReady 보내는 조건', () => {
  it('가려진 WebView·탭 화면으로 넘긴 첫 화면은 보내지 않고, 보이게 되면 보낸다', async () => {
    const { notifyAppReady } = await load();
    setVisibility('hidden');
    expect(notifyAppReady()).toBe(false);
    setVisibility('visible');
    state.handedOff = true;
    expect(notifyAppReady()).toBe(false);
    expect(shell.appReady).not.toHaveBeenCalled();
    state.handedOff = false;
    expect(notifyAppReady()).toBe(true);
    expect(shell.appReady).toHaveBeenCalledTimes(1);
  });
});

describe('updateCheckGate(#637)', () => {
  it('확인하는 쪽이 없으면 기다리지 않는다', async () => {
    const { updateCheckGate } = await load();
    expect(updateCheckGate.passed()).toBe(true);
  });

  it('확인을 시작하면 끝날 때까지 막고, 끝나면 구독자에게 한 번 알린다', async () => {
    const { updateCheckGate } = await load();
    const listener = vi.fn();
    updateCheckGate.subscribe(listener);
    updateCheckGate.begin();
    expect(updateCheckGate.passed()).toBe(false);

    updateCheckGate.done();
    updateCheckGate.done();
    expect(updateCheckGate.passed()).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);
    // 끝난 뒤 다시 시작해도 막지 않음(앱으로 돌아와 다시 확인할 때)
    updateCheckGate.begin();
    expect(updateCheckGate.passed()).toBe(true);
  });
});
