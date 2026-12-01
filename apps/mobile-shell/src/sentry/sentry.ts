import * as Sentry from '@sentry/react-native';
import { keepShellBreadcrumb, sanitizeSentryEvent } from './sanitize-sentry-event';

Sentry.init({
  dsn: process.env.EXPO_PUBLIC_SENTRY_DSN ?? '',
  enabled: !__DEV__ && Boolean(process.env.EXPO_PUBLIC_SENTRY_DSN),
  environment: process.env.EXPO_PUBLIC_SENTRY_ENVIRONMENT ?? 'production',
  sendDefaultPii: false,
  // 쉘이 직접 남기는 이동 기록만(src/sentry/shell-trail.ts, #635). 자동 수집은 beforeBreadcrumb와 아래 네이티브 옵션으로 막음
  maxBreadcrumbs: 30,
  beforeBreadcrumb: keepShellBreadcrumb,
  // 네이티브 iOS 자동 기록(요청 주소·시스템 이벤트)은 JS 정제를 거치지 않는 네이티브 이벤트에도 붙어 끔
  enableNetworkBreadcrumbs: false,
  enableAutoBreadcrumbTracking: false,
  enableAutoPerformanceTracing: false,
  // 릴리스별로 오류·멈춤을 겪은 세션 비율(사용자 정보 없이)
  enableAutoSessionTracking: true,
  enableLogs: false,
  tracesSampleRate: 0,
  replaysSessionSampleRate: 0,
  replaysOnErrorSampleRate: 0,
  tracePropagationTargets: [],
  beforeSend: sanitizeSentryEvent,
});
