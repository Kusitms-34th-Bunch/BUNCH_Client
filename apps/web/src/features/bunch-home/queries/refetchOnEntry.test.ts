import type { QueryState } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { refetchOnEntry } from './refetchOnEntry';

const stateOf = (
  agoMs: number,
  extra: { isInvalidated?: boolean; status?: QueryState['status'] } = {},
) => ({
  state: {
    dataUpdatedAt: Date.now() - agoMs,
    isInvalidated: extra.isInvalidated ?? false,
    status: extra.status ?? 'success',
  },
});

describe('refetchOnEntry', () => {
  it('경계가 방금 받은 값은 붙자마자 다시 받지 않는다', () => {
    expect(refetchOnEntry(stateOf(10))).toBe(false);
  });

  it('미리 받아 둔 지 1초가 지난 값은 들어올 때 다시 받는다', () => {
    expect(refetchOnEntry(stateOf(1500))).toBe('always');
  });

  it('떠난 사이 무효화됐으면(읽음 처리 등) 1초 안에 돌아와도 다시 받는다', () => {
    expect(refetchOnEntry(stateOf(10, { isInvalidated: true }))).toBe('always');
  });

  it('실패로 낡은 표시만 켜진 경우는 다시 받지 않는다(이어 받기 실패 뒤 다시 구독)', () => {
    expect(refetchOnEntry(stateOf(10, { isInvalidated: true, status: 'error' }))).toBe(false);
  });
});
