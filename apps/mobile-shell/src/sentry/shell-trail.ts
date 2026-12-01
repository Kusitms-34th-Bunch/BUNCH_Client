/**
 * 오류 직전 흐름을 보려는 쉘 기록(#635): 탭 전환, 앱 앞/뒤 전환, 메모리 경고, WebView 불러오기·이동·오류·프로세스 종료
 * 남기는 값은 탭 ID·앱 상태·ID를 지운 경로 패턴·HTTP 상태 코드뿐(주소·사용자 정보 없음). 지금 상태는 태그로도 붙임
 */
import * as Sentry from '@sentry/react-native';
import { AppState } from 'react-native';
import { currentTabLabel } from '../tabs/tab-bar-visibility';
import { type TabId } from '../tabs/tabs';
import { tabsStore } from '../tabs/tabs-store';
import { WEB_URL } from '../web-view/app-web-url';
import { routePattern } from './route-pattern';
import { SHELL_BREADCRUMB_CATEGORY } from './sanitize-sentry-event';

// 이름은 sanitize-sentry-event의 SHELL_EVENTS와 같아야 보내짐
const record = (message: string, data: Record<string, string | number> = {}) =>
  Sentry.addBreadcrumb({ category: SHELL_BREADCRUMB_CATEGORY, level: 'info', message, data });

const tabOf = (tabId: TabId | undefined) => tabId ?? 'first';

// WebView마다 마지막 경로 패턴(탭을 바꾸면 그 탭의 경로로 web_route 태그를 맞춤)
const lastRoute = new Map<string, string>();

let shownTab = currentTabLabel(tabsStore.get());
Sentry.setTag('tab', shownTab);
// 탭 바로 바꾸면 selectedId가 아니라 focusedTab만 바뀌어 둘 다 보는 currentTabLabel로 판단
tabsStore.subscribe(() => {
  const next = currentTabLabel(tabsStore.get());
  if (next === shownTab) return;
  shownTab = next;
  Sentry.setTag('tab', next);
  Sentry.setTag('web_route', lastRoute.get(next) ?? 'unknown');
  record('tab', { tab: next });
});

// inactive(알림 센터·제어 센터·Face ID·공유 시트)는 잦고 원인 판단에 쓸모가 적어 앞/뒤 전환만
let shownState = AppState.currentState;
Sentry.setTag('app_state', shownState);
AppState.addEventListener('change', (state) => {
  if (state === 'inactive' || state === shownState) return;
  shownState = state;
  Sentry.setTag('app_state', state);
  record('app_state', { state });
});
AppState.addEventListener('memoryWarning', () => record('memory_warning'));

export const shellTrail = {
  /** 새 문서를 불러오기 시작(처음·다시 불러오기) */
  load: (tabId: TabId | undefined, url: string) => {
    // 새 문서의 첫 이동도 남기게 이전 문서의 경로를 비움
    lastRoute.delete(tabOf(tabId));
    record('webview_load', { tab: tabOf(tabId), route: routePattern(url, WEB_URL) });
  },
  /** 문서 안 이동 포함 주소가 바뀜. 같은 경로 패턴이면 남기지 않음 */
  navigate: (tabId: TabId | undefined, url: string, visible: boolean) => {
    const route = routePattern(url, WEB_URL);
    // 화면에 보이는 WebView만 태그로(뒤에서 미리 그리는 탭이 덮어쓰지 않게)
    if (visible) Sentry.setTag('web_route', route);
    if (lastRoute.get(tabOf(tabId)) === route) return;
    lastRoute.set(tabOf(tabId), route);
    record('webview_navigate', { tab: tabOf(tabId), route });
  },
  /** 불러오기 실패(HTTP 상태 코드가 있으면 함께) */
  error: (tabId: TabId | undefined, status?: number) =>
    record(
      'webview_error',
      status === undefined ? { tab: tabOf(tabId) } : { tab: tabOf(tabId), status },
    ),
  /** iOS가 웹 프로세스를 끝냄(#611) */
  terminated: (tabId: TabId | undefined) => record('webview_terminated', { tab: tabOf(tabId) }),
};
