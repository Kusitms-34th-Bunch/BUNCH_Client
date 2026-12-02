import * as Sentry from '@sentry/react-native';
import { AppState } from 'react-native';
import { shellTrail } from '../sentry/shell-trail';
import { isWebReady, reloadCover } from '../splash/state';
import { type TabId } from '../tabs/tabs';
import { isVisibleWebView } from './visible-web-view';

// 백그라운드로 간 시각과 마지막으로 백그라운드에 있던 시간(돌아온 뒤 끝난 경우를 같이 보려고)
let backgroundAt: number | null = null;
let lastBackgroundMs: number | null = null;
AppState.addEventListener('change', (state) => {
  if (state === 'background') backgroundAt = Date.now();
  else if (state === 'active' && backgroundAt !== null) {
    lastBackgroundMs = Date.now() - backgroundAt;
    backgroundAt = null;
  }
});

// 백그라운드에 있던 시간을 구간으로(정확한 값 대신 원인 판단에 필요한 만큼만 보냄)
const backgroundBucket = () => {
  const ms = backgroundAt !== null ? Date.now() - backgroundAt : lastBackgroundMs;
  if (ms === null) return 'none';
  if (ms < 60_000) return 'under-1m';
  if (ms < 600_000) return '1-10m';
  if (ms < 3_600_000) return '10-60m';
  return 'over-1h';
};

/**
 * iOS가 WebView 웹 프로세스를 끝냄(대개 백그라운드 중 메모리 정리): 원인·빈도를 오류 수집에 남기고 다시 불러옴(#611)
 * 보이는 화면이면 스플래시로 덮었다가 다시 불러온 웹이 다 그리면(appReady) 걷음(처음 실행 스플래시가 덮고 있으면 그대로)
 * 찍어 둔 화면은 눌러도 반응이 없고 걷히면 필터·스크롤이 초기화돼, 다시 시작임을 스플래시로 그대로 보여 줌
 */
export const handleContentProcessTerminated = (tabId: TabId | undefined, reload: () => void) => {
  const visible = isVisibleWebView(tabId);
  // 뒤에 오는 오류·멈춤에서도 종료가 있었음을 보이게 이동 기록에도 남김
  shellTrail.terminated(tabId);
  Sentry.captureMessage('WebView content process terminated', {
    level: 'warning',
    tags: {
      webview: tabId ?? 'first',
      visible: String(visible),
      background: backgroundBucket(),
    },
  });
  if (visible && isWebReady()) reloadCover.show();
  reload();
};
