import type { Breadcrumb, ErrorEvent } from '@sentry/react-native';

/** 쉘이 직접 남기는 이동 기록의 분류(#635). 자동 수집(콘솔·네트워크·터치)은 이 분류가 아니라 버림 */
export const SHELL_BREADCRUMB_CATEGORY = 'shell';

// 기록 이름은 shell-trail의 고정 이벤트 이름만(주소·오류 설명을 넣지 않게)
const SHELL_EVENTS = new Set([
  'tab',
  'app_state',
  'memory_warning',
  'webview_load',
  'webview_navigate',
  'webview_error',
  'webview_terminated',
]);
// 기록에 남길 수 있는 값(탭 ID·앱 상태·경로 패턴·HTTP 상태 코드). 문자열·숫자만
const BREADCRUMB_DATA_KEYS = ['tab', 'state', 'route', 'status'] as const;

/** 쉘 기록만 남기고 정해 둔 값만 다시 담음. 자동 수집 기록이면 null(beforeBreadcrumb에서 버림) */
export function keepShellBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb | null {
  if (breadcrumb.category !== SHELL_BREADCRUMB_CATEGORY) return null;
  if (!SHELL_EVENTS.has(breadcrumb.message ?? '')) return null;
  const data: Record<string, string | number> = {};
  for (const key of BREADCRUMB_DATA_KEYS) {
    const value: unknown = breadcrumb.data?.[key];
    if (typeof value === 'string' || typeof value === 'number') data[key] = value;
  }
  return {
    category: SHELL_BREADCRUMB_CATEGORY,
    message: breadcrumb.message,
    level: breadcrumb.level,
    timestamp: breadcrumb.timestamp,
    data,
  };
}

function sanitizeErrorMessage(message: string): string {
  // 패턴 밖 개인정보는 탐지할 수 없으므로 오류 생성 시 사용자 원문 포함 금지
  return message
    .replace(/https?:\/\/[^\s<>"']+/gi, '[redacted-url]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[redacted-email]')
    .replace(/(\b(?:authorization|cookie)\s*:\s*)[^\r\n]*/gi, '$1[redacted]')
    .replace(/\bBearer\s+[^\s,;"']+/gi, 'Bearer [redacted]')
    .replace(/\beyJ[A-Za-z0-9_-]*\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, '[redacted]')
    .replace(
      /(\b(?:access[_-]?token|refresh[_-]?token|id[_-]?token|token|password|passwd|secret|api[_-]?key|authorization|cookie|invite[_-]?(?:token|code)|otp)["']?\s*[:=]\s*)(?:"(?:\\.|[^"\\])*(?:"|$)|'(?:\\.|[^'\\])*(?:'|$)|Bearer \[redacted\]|\[redacted\]|[^\s,;&}\]]+)/gi,
      '$1[redacted]',
    )
    .replace(/\b01[016789][- .]?\d{3,4}[- .]?\d{4}\b/g, '[redacted-phone]');
}

export function sanitizeSentryEvent(event: ErrorEvent): ErrorEvent {
  // 사용자 행동·요청 원문 제거, 오류 설명의 민감한 값만 마스킹. 이동 기록은 쉘 기록만 다시 걸러 남김
  delete event.request;
  delete event.user;
  delete event.extra;
  delete event.contexts;
  const breadcrumbs = (event.breadcrumbs ?? [])
    .map(keepShellBreadcrumb)
    .filter((breadcrumb) => breadcrumb !== null);
  if (breadcrumbs.length > 0) event.breadcrumbs = breadcrumbs;
  else delete event.breadcrumbs;
  if (typeof event.message === 'string') {
    event.message = sanitizeErrorMessage(event.message);
  } else {
    delete event.message;
  }
  for (const exception of event.exception?.values ?? []) {
    if (typeof exception.value === 'string') {
      exception.value = sanitizeErrorMessage(exception.value);
    }
  }
  return event;
}
