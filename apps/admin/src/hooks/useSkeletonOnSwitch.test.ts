import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useSkeletonOnSwitch } from './useSkeletonOnSwitch';

type Props = { tab: string; isPlaceholderData: boolean; hasData: boolean };

const RECEIVED: Props = { tab: 'received', isPlaceholderData: false, hasData: true };

const setup = () =>
  renderHook(
    ({ tab, isPlaceholderData, hasData }: Props) =>
      useSkeletonOnSwitch(tab, { isPlaceholderData, hasData }),
    { initialProps: RECEIVED },
  );

describe('useSkeletonOnSwitch', () => {
  it('탭을 바꿔 이전 탭 목록을 대신 보여 주는 동안 true, 새 탭 값을 받으면 false', () => {
    const { result, rerender } = setup();
    expect(result.current).toBe(false);

    rerender({ tab: 'dismissed', isPlaceholderData: true, hasData: false });
    expect(result.current).toBe(true);

    rerender({ tab: 'dismissed', isPlaceholderData: false, hasData: true });
    expect(result.current).toBe(false);
  });

  it('같은 탭에서 페이지·정렬·검색을 바꾸는 동안은 이전 목록을 그대로 둔다(false)', () => {
    const { result, rerender } = setup();
    rerender({ tab: 'received', isPlaceholderData: true, hasData: false });
    expect(result.current).toBe(false);
  });

  it('바꾼 탭이 이미 받아 둔 목록이면 바로 그 목록, 그 뒤 같은 탭 조건 변경은 평소대로', () => {
    const { result, rerender } = setup();
    rerender({ tab: 'dismissed', isPlaceholderData: false, hasData: true });
    expect(result.current).toBe(false);
    rerender({ tab: 'dismissed', isPlaceholderData: true, hasData: false });
    expect(result.current).toBe(false);
  });

  it('새 탭이 실패한 뒤 같은 탭에서 조건을 바꿔 이전 탭 값이 다시 들어와도 숨긴다', () => {
    const { result, rerender } = setup();
    rerender({ tab: 'dismissed', isPlaceholderData: true, hasData: false });
    // 실패: 값 없음, 대신 보여 주는 값도 없음
    rerender({ tab: 'dismissed', isPlaceholderData: false, hasData: false });
    // 같은 탭에서 정렬을 바꿈 → 마지막으로 받은 접수 탭 값이 placeholder로
    rerender({ tab: 'dismissed', isPlaceholderData: true, hasData: false });
    expect(result.current).toBe(true);
  });
});
