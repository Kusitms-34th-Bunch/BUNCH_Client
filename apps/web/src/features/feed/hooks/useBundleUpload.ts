'use client';

import { toast } from '@app/design-system';
import { useEffect, useSyncExternalStore } from 'react';
import { usePreservedCallback } from 'react-simplikit';
import { type BundleUpload, bundleUploadStore } from '@/shared/lib/bundleUpload';
import { UPLOAD_STATUS_REMOVE_AT } from '@/shared/lib/uploadStatusMotion';
import { useRefreshFeedLists } from '../queries/feed';

// 다른 탭 WebView가 바꾼 값을 다시 읽는 간격(올리는 중에만)
const REFRESH_MS = 500;

const isVisible = () => document.visibilityState === 'visible';

/**
 * 피드 위 번들 업로드 상태(#791). 공개 범위 화면이 보낸 발행의 진행·결과를 피드가 보이는 동안 이어 보임
 * - 완료: 피드가 보이는 순간부터 유지 시간을 세고, 새 번들이 보이도록 피드를 다시 받음. 접힘이 끝나면 지움
 * - 실패: 피드가 보이는 순간 토스트로 알리고 지움(초안은 그대로라 다시 올릴 수 있음)
 */
export function useBundleUpload(): BundleUpload | undefined {
  // 렌더마다 새로 만들어지는 함수라 effect가 다시 돌지 않게 고정
  const refreshFeed = usePreservedCallback(useRefreshFeedLists());
  const upload = useSyncExternalStore(
    bundleUploadStore.subscribe,
    bundleUploadStore.getSnapshot,
    bundleUploadStore.getServerSnapshot,
  );
  const id = upload?.id;
  const phase = upload?.phase;
  const shownAt = upload?.shownAt;
  const message = upload?.message;

  // 보낸 화면이 다른 WebView면 storage 이벤트가 오지 않을 수 있어, 다시 보일 때와 올리는 동안 직접 읽음
  useEffect(() => {
    const refresh = () => {
      if (isVisible()) bundleUploadStore.refresh();
    };
    refresh();
    document.addEventListener('visibilitychange', refresh);
    const timer = phase === 'uploading' ? window.setInterval(refresh, REFRESH_MS) : undefined;
    return () => {
      document.removeEventListener('visibilitychange', refresh);
      window.clearInterval(timer);
    };
  }, [phase]);

  useEffect(() => {
    if (id === undefined || (phase !== 'complete' && phase !== 'failed')) return;
    if (phase === 'complete' && shownAt !== undefined) {
      const timer = window.setTimeout(
        () => bundleUploadStore.clear(id),
        Math.max(0, shownAt + UPLOAD_STATUS_REMOVE_AT - Date.now()),
      );
      return () => window.clearTimeout(timer);
    }
    const settle = () => {
      // 먼저 처리돼 지워진 결과는 다시 알리지 않음(개발 모드 effect 두 번 실행 포함)
      if (!isVisible() || bundleUploadStore.getSnapshot()?.id !== id) return;
      if (phase === 'failed') {
        if (message) toast(message);
        bundleUploadStore.clear(id);
        return;
      }
      bundleUploadStore.markShown(id);
      void refreshFeed();
    };
    settle();
    document.addEventListener('visibilitychange', settle);
    return () => document.removeEventListener('visibilitychange', settle);
  }, [id, phase, shownAt, message, refreshFeed]);

  return phase === 'failed' ? undefined : upload;
}
