import type * as DesignSystem from '@app/design-system';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bundleUploadStore } from '@/shared/lib/bundleUpload';
import { getPendingToast } from '@/shared/lib/navigation/toastAfterNavigation';
import { createQueryWrapper, createTestQueryClient } from '@/shared/query/testing';
import { DraftProvider } from '../../contexts/DraftProvider';
import { BundleDraftVisibility } from './BundleDraftVisibility';

type ToastArgs = Parameters<typeof DesignSystem.toast>;
const toast = vi.fn<(..._args: ToastArgs) => void>();
vi.mock('@app/design-system', async (importOriginal) => ({
  ...(await importOriginal<typeof DesignSystem>()),
  toast: (...args: ToastArgs) => toast(...args),
}));

// 초안 화면 동작은 샘플 초안 대역으로 확인하고, 서버 연동은 useDraft 테스트가 가짜 서버로 확인
vi.mock('../../hooks/useDraft', async () => ({
  useDraft: (await import('../../testing/useDraftFixture')).useDraftFixture,
}));

const back = vi.fn();
const replace = vi.fn();
const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ back, replace, push }) }));
vi.mock('@/shared/lib/lottieLight', () => ({ LottieLight: () => <span data-testid="lottie" /> }));

const renderVisibility = (draftId: string | undefined = 'draft-1') =>
  render(
    <DraftProvider draftId={draftId}>
      <BundleDraftVisibility bunchName="여행가조" />
    </DraftProvider>,
    { wrapper: createQueryWrapper(createTestQueryClient()) },
  );

beforeEach(() => {
  vi.clearAllMocks();
  bundleUploadStore.reset();
});

describe('BundleDraftVisibility', () => {
  it('샘플 초안은 공개 범위를 고르기 전에는 「업로드」가 꺼져 있다', async () => {
    renderVisibility();

    expect(await screen.findByRole('button', { name: '업로드' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('radio', { name: '멤버 공개' })).not.toBeChecked();
  });

  it('「공개」로 「업로드」하면 응답을 기다리지 않고 피드로 이동(replace)하고, 결과는 업로드 상태로 넘긴다(#791)', async () => {
    renderVisibility();

    await userEvent.click(await screen.findByRole('radio', { name: '전체 공개' }));
    await userEvent.click(screen.getByRole('button', { name: '업로드' }));

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/feed'));
    await waitFor(() => expect(bundleUploadStore.getSnapshot()?.phase).toBe('complete'));
    expect(bundleUploadStore.getSnapshot()?.bunchName).toBe('여행가조');
    // 완료는 피드 상태 줄로만 알림(번치 홈 이동·완료 토스트 없음)
    expect(replace).not.toHaveBeenCalledWith('/bunch');
    expect(toast).not.toHaveBeenCalled();
    expect(getPendingToast()).toBeNull();
  });

  it('「멤버 공개」로 「업로드」하면 이 화면에서 발행을 끝낸 뒤 번치 홈으로 이동하고 완료 토스트를 예약한다', async () => {
    renderVisibility();

    await userEvent.click(await screen.findByRole('radio', { name: '멤버 공개' }));
    await userEvent.click(screen.getByRole('button', { name: '업로드' }));

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/bunch'));
    expect(getPendingToast()?.message).toBe('번들을 업로드했어요.');
    expect(replace).not.toHaveBeenCalledWith('/feed');
    // 피드에 나오지 않는 번들이라 피드 상태 줄을 쓰지 않음
    expect(bundleUploadStore.getSnapshot()).toBeUndefined();
  });

  it('돌아갈 기록이 없으면 뒤로 가기가 작성 화면으로 이동한다', async () => {
    renderVisibility();

    await userEvent.click(await screen.findByRole('button', { name: '뒤로 가기' }));

    expect(replace).toHaveBeenCalledWith('/bunch/drafts/draft-1');
  });

  it('뒤로 가면 고른 공개 범위를 버린다(다시 들어오면 아무것도 고르지 않은 상태)', async () => {
    renderVisibility();

    await userEvent.click(await screen.findByRole('radio', { name: '멤버 공개' }));
    expect(screen.getByRole('radio', { name: '멤버 공개' })).toBeChecked();
    await userEvent.click(screen.getByRole('button', { name: '뒤로 가기' }));

    expect(screen.getByRole('radio', { name: '멤버 공개' })).not.toBeChecked();
  });

  it('화면 안의 뒤로 가기 버튼 없이 떠나도(브라우저 뒤로 가기) 고른 공개 범위를 버린다', async () => {
    // 같은 초안 provider 아래에서 공개 범위 화면만 닫았다 다시 여는 상황(layout이 유지되는 route 이동)
    function Harness() {
      const [shown, setShown] = useState(true);
      return (
        <>
          <button type="button" onClick={() => setShown((current) => !current)}>
            화면 전환
          </button>
          {shown ? <BundleDraftVisibility /> : null}
        </>
      );
    }
    render(
      <DraftProvider draftId="draft-1">
        <Harness />
      </DraftProvider>,
      { wrapper: createQueryWrapper(createTestQueryClient()) },
    );

    await userEvent.click(await screen.findByRole('radio', { name: '멤버 공개' }));
    expect(screen.getByRole('radio', { name: '멤버 공개' })).toBeChecked();
    await userEvent.click(screen.getByRole('button', { name: '화면 전환' }));
    await userEvent.click(screen.getByRole('button', { name: '화면 전환' }));

    expect(await screen.findByRole('radio', { name: '멤버 공개' })).not.toBeChecked();
  });
});
