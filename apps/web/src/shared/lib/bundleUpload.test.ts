import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bundleUploadStore } from './bundleUpload';

beforeEach(() => bundleUploadStore.reset());
afterEach(() => vi.useRealTimers());

describe('bundleUploadStore(#791)', () => {
  it('시작하면 올리는 중, 결과를 알리면 완료·실패로 바뀌고 지우면 사라진다', () => {
    const id = bundleUploadStore.start({ bunchName: '여행가조', thumbnailUrl: 'https://img/1' });
    expect(bundleUploadStore.getSnapshot()).toMatchObject({
      id,
      bunchName: '여행가조',
      thumbnailUrl: 'https://img/1',
      phase: 'uploading',
    });

    bundleUploadStore.finish(id);
    expect(bundleUploadStore.getSnapshot()?.phase).toBe('complete');
    bundleUploadStore.clear(id);
    expect(bundleUploadStore.getSnapshot()).toBeUndefined();

    const next = bundleUploadStore.start({ bunchName: '여행가조' });
    bundleUploadStore.finish(next, { message: '실패 안내' });
    expect(bundleUploadStore.getSnapshot()).toMatchObject({
      phase: 'failed',
      message: '실패 안내',
    });
  });

  it('새로 보내면 앞 줄의 늦은 결과는 무시한다', () => {
    const first = bundleUploadStore.start({ bunchName: 'A' });
    const second = bundleUploadStore.start({ bunchName: 'B' });

    bundleUploadStore.finish(first, { message: '실패' });

    expect(bundleUploadStore.getSnapshot()).toMatchObject({ id: second, phase: 'uploading' });
  });

  it('다른 문서(탭 WebView)가 저장소에 쓴 값을 읽고, refresh로 구독자에게 알린다', () => {
    const listener = vi.fn();
    const unsubscribe = bundleUploadStore.subscribe(listener);
    localStorage.setItem(
      'bunch:bundle-upload',
      JSON.stringify({ id: Date.now(), bunchName: '다른 탭', phase: 'uploading' }),
    );

    bundleUploadStore.refresh();

    expect(listener).toHaveBeenCalled();
    expect(bundleUploadStore.getSnapshot()?.bunchName).toBe('다른 탭');
    unsubscribe();
  });

  it('응답을 받을 화면이 사라져 오래 올리는 중으로 남은 줄과, 피드가 10분 넘게 보지 못한 결과는 없는 것으로 본다', () => {
    vi.useFakeTimers();
    const id = bundleUploadStore.start({ bunchName: '여행가조' });
    vi.advanceTimersByTime(60_001);
    expect(bundleUploadStore.getSnapshot()).toBeUndefined();

    const done = bundleUploadStore.start({ bunchName: '여행가조' });
    expect(done).not.toBe(id);
    bundleUploadStore.finish(done);
    vi.advanceTimersByTime(10 * 60_000 + 1);
    expect(bundleUploadStore.getSnapshot()).toBeUndefined();
  });

  it('피드가 붙잡은 완료 줄은 저장소에서 빠져 시간이 지나도 이 문서에 남고, 내려놓으면 사라진다', () => {
    vi.useFakeTimers();
    const id = bundleUploadStore.start({ bunchName: '여행가조' });
    expect(bundleUploadStore.hold(id)).toBe(false);
    bundleUploadStore.finish(id);

    expect(bundleUploadStore.hold(id)).toBe(true);
    // 두 번째부터는 이미 붙잡음
    expect(bundleUploadStore.hold(id)).toBe(false);
    // 앱을 다시 열면(새 문서) 보이지 않도록 저장소에서는 지움
    expect(localStorage.getItem('bunch:bundle-upload')).toBeNull();
    vi.advanceTimersByTime(60 * 60_000);
    expect(bundleUploadStore.getSnapshot()).toMatchObject({ id, phase: 'complete' });

    bundleUploadStore.release();
    expect(bundleUploadStore.getSnapshot()).toBeUndefined();
  });

  it('붙잡은 완료 줄이 있어도 다음 업로드가 실패해 지워지면 앞 완료 줄을 다시 보이지 않는다', () => {
    const first = bundleUploadStore.start({ bunchName: '여행가조' });
    bundleUploadStore.finish(first);
    bundleUploadStore.hold(first);

    const next = bundleUploadStore.start({ bunchName: '여행가조' });
    expect(bundleUploadStore.getSnapshot()?.id).toBe(next);
    bundleUploadStore.finish(next, { message: '실패 안내' });
    expect(bundleUploadStore.getSnapshot()?.phase).toBe('failed');
    bundleUploadStore.clear(next);

    expect(bundleUploadStore.getSnapshot()).toBeUndefined();
  });

  it('올리는 중 표시가 만료된 뒤 늦게 온 같은 업로드의 완료는 받고, 바뀐 업로드의 결과는 계속 무시한다', () => {
    vi.useFakeTimers();
    const id = bundleUploadStore.start({ bunchName: '여행가조' });
    vi.advanceTimersByTime(60_001);
    expect(bundleUploadStore.getSnapshot()).toBeUndefined();

    bundleUploadStore.finish(id);
    expect(bundleUploadStore.getSnapshot()).toMatchObject({ id, phase: 'complete' });

    const next = bundleUploadStore.start({ bunchName: '여행가조' });
    bundleUploadStore.finish(id, { message: '실패' });
    expect(bundleUploadStore.getSnapshot()).toMatchObject({ id: next, phase: 'uploading' });
  });

  it('저장소 쓰기만 실패하면(용량 부족) 이 문서 안의 값으로 이어간다', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    try {
      const id = bundleUploadStore.start({ bunchName: '여행가조' });
      expect(bundleUploadStore.getSnapshot()).toMatchObject({ id, phase: 'uploading' });
      bundleUploadStore.finish(id);
      expect(bundleUploadStore.getSnapshot()).toMatchObject({ id, phase: 'complete' });
    } finally {
      setItem.mockRestore();
    }
  });
});
