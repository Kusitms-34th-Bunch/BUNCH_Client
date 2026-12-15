import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bundleUploadStore } from './bundleUpload';
import { UPLOAD_STATUS_REMOVE_AT } from './uploadStatusMotion';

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

  it('응답을 받을 화면이 사라져 오래 올리는 중으로 남은 줄과, 보인 뒤 접힘이 끝난 완료 줄은 없는 것으로 본다', () => {
    vi.useFakeTimers();
    const id = bundleUploadStore.start({ bunchName: '여행가조' });
    vi.advanceTimersByTime(60_001);
    expect(bundleUploadStore.getSnapshot()).toBeUndefined();

    const done = bundleUploadStore.start({ bunchName: '여행가조' });
    expect(done).not.toBe(id);
    bundleUploadStore.finish(done);
    bundleUploadStore.markShown(done);
    vi.advanceTimersByTime(UPLOAD_STATUS_REMOVE_AT + 1);
    expect(bundleUploadStore.getSnapshot()).toBeUndefined();
  });
});
