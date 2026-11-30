'use client';

import { useEffect } from 'react';
import AppError from '../error';

/**
 * 겹쳐 띄운 화면(사진 상세 등)의 오류. 이 영역은 (app)의 오류 경계 밖이라 따로 두고, 같은 덮개(fixed) 안에 같은 안내를 보임
 * 뒤로 가기는 겹친 화면을 닫음
 */
export default function OverlayError(props: Parameters<typeof AppError>[0]) {
  // 사진 상세가 오류로 빠지며 푼 뒤 화면 inert를 덮개가 떠 있는 동안 다시 걸고, 닫히면 이전 값으로
  useEffect(() => {
    const under = document.querySelector<HTMLElement>('[data-overlay-under]');
    if (!under) return;
    const previous = under.inert;
    under.inert = true;
    return () => {
      under.inert = previous;
    };
  }, []);
  return (
    // data-screen-overlay: 사진 상세처럼 모달로 보고 iOS 시스템 탭 바를 숨김(useModalOpen)
    <div
      data-screen-overlay=""
      className="bg-surface-primary fixed inset-0 z-40 mx-auto flex w-full max-w-(--app-max-width) flex-col pt-(--safe-area-top) pr-(--safe-area-right) pb-(--safe-area-bottom) pl-(--safe-area-left)"
    >
      <AppError {...props} />
    </div>
  );
}
