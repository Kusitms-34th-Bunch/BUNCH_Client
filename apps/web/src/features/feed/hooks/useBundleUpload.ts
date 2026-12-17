'use client';

import { toast } from '@app/design-system';
import { useEffect, useSyncExternalStore } from 'react';
import { usePreservedCallback } from 'react-simplikit';
import { type BundleUpload, bundleUploadStore } from '@/shared/lib/bundleUpload';
import { useRefreshFeedLists } from '../queries/feed';

// 다른 탭 WebView가 바꾼 값을 다시 읽는 간격(올리는 중에만)
const REFRESH_MS = 500;

const isVisible = () => document.visibilityState === 'visible';

/**
 * 피드 위 번들 업로드 상태(#791). 공개 범위 화면이 보낸 발행의 진행·결과를 피드가 보이는 동안 이어 보임
 * - 완료: 피드가 보이는 순간 이 문서에 붙잡고 새 번들이 보이도록 피드를 다시 받음. 다른 탭에 다녀와도 남고 당겨서 새로고침·앱 다시 열기에 사라짐
 * - 실패: 피드가 보이는 순간 토스트로 알리고 지움(초안은 그대로라 다시 올릴 수 있음, 실패 줄 디자인 전까지)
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
    // 먼저 처리된 결과는 다시 알리지 않음(개발 모드 effect 두 번 실행·붙잡은 줄로 다시 들어옴 포함)
    const settle = () => {
      if (!isVisible()) return;
      if (phase === 'complete') {
        if (bundleUploadStore.hold(id)) void refreshFeed();
        return;
      }
      if (bundleUploadStore.getSnapshot()?.id !== id) return;
      if (message) toast(message);
      bundleUploadStore.clear(id);
    };
    settle();
    document.addEventListener('visibilitychange', settle);
    return () => document.removeEventListener('visibilitychange', settle);
  }, [id, phase, message, refreshFeed]);

  return phase === 'failed' ? undefined : upload;
}
