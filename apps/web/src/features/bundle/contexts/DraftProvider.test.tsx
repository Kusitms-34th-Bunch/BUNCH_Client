import type * as DesignSystem from '@app/design-system';
import { act, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { mockDb } from '@/mocks/db';
import { MOCK_BUNCH_ID, MOCK_PHOTO_IDS, MOCK_MEMBER_IDS } from '@/mocks/db/seed';
// 가짜 서버 응답에 기대므로 직접 연결(PR의 `--changed`가 handler 변경 때 이 테스트를 고르게)
import { server } from '@/mocks/server';
import { createIdempotencyKey } from '@/shared/api/client/idempotencyKey';
import { createQueryWrapper, createTestQueryClient } from '@/shared/query/testing';
import { createBundle } from '../api/bundles';
import { useDraftContext } from './draftContext';
import { DraftProvider } from './DraftProvider';

vi.mock('@app/design-system', async (importOriginal) => ({
  ...(await importOriginal<typeof DesignSystem>()),
  toast: vi.fn(),
}));

const bunchId = String(MOCK_BUNCH_ID);
const newDraft = async () =>
  (
    await createBundle(bunchId, [String(MOCK_PHOTO_IDS.S4)], createIdempotencyKey(), [
      String(MOCK_MEMBER_IDS.memberA),
    ])
  ).id;

// 보이는 제목과 제목 입력 동작을 노출하는 소비자
function Consumer() {
  const { state, actions } = useDraftContext();
  const title = state.kind === 'ready' ? state.draft.title : state.kind;
  return (
    <>
      <p data-testid="title">{title}</p>
      <button onClick={() => actions.setTitle('이전 초안의 제목')}>입력</button>
    </>
  );
}

describe('DraftProvider', () => {
  it('초안 id가 바뀌면 이전 초안의 보관 입력이 새 초안으로 넘어가지 않는다', async () => {
    const first = await newDraft();
    const second = await newDraft();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    onTestFinished(() => void vi.useRealTimers());
    // 새 초안으로 나가는 제목 저장 요청을 셈(응답이 끝나기 전에 보낸 것까지)
    const secondTitleSaves: string[] = [];
    const countSave = ({ request }: { request: Request }) => {
      const path = new URL(request.url).pathname;
      if (request.method === 'PATCH' && path.includes(`/bundles/${second}/title`)) {
        secondTitleSaves.push(path);
      }
    };
    server.events.on('request:start', countSave);
    onTestFinished(() => void server.events.removeListener('request:start', countSave));
    const wrapper = createQueryWrapper(createTestQueryClient());
    const view = render(
      <DraftProvider draftId={first}>
        <Consumer />
      </DraftProvider>,
      { wrapper },
    );
    await waitFor(() => expect(screen.getByTestId('title').textContent).toBe(''));

    // 첫 초안에서 입력한 직후(저장 전) 다른 초안으로 바뀜
    act(() => screen.getByRole('button', { name: '입력' }).click());
    view.rerender(
      <DraftProvider draftId={second}>
        <Consumer />
      </DraftProvider>,
    );

    await waitFor(() => expect(screen.getByTestId('title').textContent).toBe(''));
    // 저장 지연(1초)이 지나도 새 초안에는 이전 초안의 입력을 보내지 않음
    await act(() => vi.advanceTimersByTimeAsync(1500));
    expect(secondTitleSaves).toEqual([]);
    expect(mockDb.get().bundles.find((bundle) => String(bundle.id) === second)?.title).toBe('');
  });
});
