import type * as DesignSystem from '@app/design-system';
import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bundleUploadStore } from '@/shared/lib/bundleUpload';
import { createQueryWrapper, createTestQueryClient } from '@/shared/query/testing';
import { FEED_MESSAGES } from '../constants/messages';
import { FeedUploadStatus } from './FeedUploadStatus';

type ToastArgs = Parameters<typeof DesignSystem.toast>;
const toast = vi.fn<(..._args: ToastArgs) => void>();
vi.mock('@app/design-system', async (importOriginal) => ({
  ...(await importOriginal<typeof DesignSystem>()),
  toast: (...args: ToastArgs) => toast(...args),
}));

const renderStatus = () =>
  render(<FeedUploadStatus />, { wrapper: createQueryWrapper(createTestQueryClient()) });

beforeEach(() => {
  vi.clearAllMocks();
  bundleUploadStore.reset();
});

describe('FeedUploadStatus(#791)', () => {
  it('올리는 번들이 없으면 상태 줄을 그리지 않는다', () => {
    renderStatus();

    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('올리는 중에는 「{번치}에 번들 업로드 중..」과 값 없는 진행 바를 보인다', () => {
    bundleUploadStore.start({ bunchName: '여행가조' });
    renderStatus();

    const bar = screen.getByRole('progressbar', { name: '여행가조에 번들 업로드 중..' });
    expect(bar).not.toHaveAttribute('aria-valuenow');
    expect(screen.getByRole('status')).toHaveTextContent('여행가조에 번들 업로드 중..');
  });

  it('완료되면 결과 문구와 둘째 줄 안내를 보이고 보인 시각을 남긴다', () => {
    const id = bundleUploadStore.start({ bunchName: '여행가조' });
    renderStatus();

    act(() => bundleUploadStore.finish(id));

    // 보이는 결과 문구와 읽어 주는 상태 문구
    expect(screen.getAllByText('여행가조에 번들이 업로드 되었어요!')).toHaveLength(2);
    expect(screen.getByRole('status')).toHaveTextContent('여행가조에 번들이 업로드 되었어요!');
    expect(screen.getByText(FEED_MESSAGES.bundleUploadedHint)).toBeInTheDocument();
    expect(FEED_MESSAGES.bundleUploadedHint).toBe('친구들과 공유해보세요.');
    expect(bundleUploadStore.getSnapshot()?.shownAt).toEqual(expect.any(Number));
  });

  it('번치 이름을 받지 못했으면 이름 없이 「번들 업로드 중..」·「번들이 업로드 되었어요!」로 안내한다', () => {
    const id = bundleUploadStore.start({ bunchName: '' });
    renderStatus();

    expect(screen.getByRole('progressbar', { name: '번들 업로드 중..' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('번들 업로드 중..');

    act(() => bundleUploadStore.finish(id));

    expect(screen.getByRole('status')).toHaveTextContent(/^번들이 업로드 되었어요!$/);
  });

  it('응답을 받을 화면이 사라져 1분 넘게 올리는 중이면 줄을 버린다', async () => {
    vi.useFakeTimers();
    try {
      bundleUploadStore.start({ bunchName: '여행가조' });
      renderStatus();
      expect(screen.getByRole('progressbar')).toBeInTheDocument();

      await act(() => vi.advanceTimersByTimeAsync(61_000));

      expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('실패하면 상태 줄을 접고 받은 안내를 토스트로 띄운 뒤 지운다', () => {
    const id = bundleUploadStore.start({ bunchName: '여행가조' });
    renderStatus();

    act(() => bundleUploadStore.finish(id, { message: '번들을 업로드하지 못했어요.' }));

    expect(toast).toHaveBeenCalledWith('번들을 업로드하지 못했어요.');
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(bundleUploadStore.getSnapshot()).toBeUndefined();
  });
});
