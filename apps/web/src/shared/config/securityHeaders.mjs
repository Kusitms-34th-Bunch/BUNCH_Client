// @ts-check
// 모든 응답에 붙이는 보안 헤더(next.config.mjs headers, #558). 빌드 시점의 공개 환경 변수로 출처를 정함
// CSP는 강제(#626, Report-Only로 운영 위반 보고를 모은 뒤 전환), 위반은 계속 Sentry에 보고

/** @param {string | undefined} raw */
const originOf = (raw) => {
  try {
    return raw ? new URL(raw).origin : undefined;
  } catch {
    return undefined;
  }
};

/**
 * Sentry DSN(`https://<key>@<host>/<projectId>`)에서 CSP 위반 보고 주소 계산
 * @param {string} dsn
 * @param {string} [environment]
 */
export const sentryCspReportUri = (dsn, environment) => {
  try {
    const url = new URL(dsn);
    const projectId = url.pathname.replace(/^\//, '');
    if (!url.username || !projectId) return undefined;
    const query = new URLSearchParams({ sentry_key: url.username });
    if (environment) query.set('sentry_environment', environment);
    return `${url.origin}/api/${projectId}/security/?${query}`;
  } catch {
    return undefined;
  }
};

// PostHog 기본 호스트(posthog.ts api_host와 같은 값)는 확장 스크립트(클릭 히트맵 등)를 assets 호스트에서 받음
/** @param {string | undefined} host */
const posthogOrigins = (host) => {
  const origin = originOf(host || 'https://us.i.posthog.com');
  if (!origin) return [];
  const assets = origin.replace(
    /^https:\/\/(us|eu)\.i\.posthog\.com$/,
    'https://$1-assets.i.posthog.com',
  );
  return assets === origin ? [origin] : [origin, assets];
};

// Cloudflare Web Analytics(프록시가 페이지에 넣는 수집 스크립트, 기획이 방문 통계로 씀): 스크립트를 받는 곳과 보내는 곳
const CLOUDFLARE_ANALYTICS_SCRIPT = 'https://static.cloudflareinsights.com';
const CLOUDFLARE_ANALYTICS_BEACON = 'https://cloudflareinsights.com';

// 사진 원본을 브라우저가 직접 올리는 R2 저장소(presign 주소 호스트, 운영·개발 같은 고정 호스트, #798)
const UPLOAD_STORAGE_ORIGIN = 'https://67e6dbcbc1d362cf8d959c8b3131593f.r2.cloudflarestorage.com';
// 가짜 서버 빌드의 저장소 주소(mocks/handlers/photos.ts MOCK_STORAGE_ORIGIN과 같은 값)
const MOCK_UPLOAD_STORAGE_ORIGIN = 'https://storage.bunch.test';

/**
 * @param {Record<string, string | undefined>} env
 * @param {{ report?: boolean, cloudflareAnalytics?: boolean }} [options] 보고 주소·Cloudflare 분석 허용 여부(기본 둘 다)
 */
export const buildCsp = (env, { report = true, cloudflareAnalytics = true } = {}) => {
  const posthog = posthogOrigins(env.NEXT_PUBLIC_POSTHOG_HOST);
  const sentry = originOf(env.NEXT_PUBLIC_SENTRY_DSN);
  const ws = originOf(env.NEXT_PUBLIC_WS_URL);
  // TestFlight 테스터용 쉘이 연결하는 개발 백엔드(#581)
  const wsStaging = originOf(env.NEXT_PUBLIC_WS_URL_STAGING);
  const reportUri =
    env.NEXT_PUBLIC_SENTRY_DSN &&
    sentryCspReportUri(
      env.NEXT_PUBLIC_SENTRY_DSN,
      env.NEXT_PUBLIC_SENTRY_ENVIRONMENT ?? env.NODE_ENV,
    );
  // Next 인라인 스크립트(하이드레이션 데이터)는 nonce 없이 'unsafe-inline'. nonce는 모든 페이지가 동적 렌더가 돼 보류
  // nonce로 바꾸면 (app) layout의 세션 선행 요청 스크립트(earlySession, #658)에도 nonce를 넘겨야 함(없으면 조용히 막히고 기존 요청으로 동작)
  // 초대 진입 페이지의 쉘 표시 스크립트(MARK_NATIVE_SHELL_SCRIPT, #686)도 같음(없으면 앱 안에서 브라우저용 진입 화면이 잠깐 보임)
  const cloudflare = cloudflareAnalytics
    ? { script: [CLOUDFLARE_ANALYTICS_SCRIPT], connect: [CLOUDFLARE_ANALYTICS_BEACON] }
    : { script: [], connect: [] };
  const storage = [
    UPLOAD_STORAGE_ORIGIN,
    env.NEXT_PUBLIC_API_MOCKING === 'enabled' ? MOCK_UPLOAD_STORAGE_ORIGIN : undefined,
  ];
  // wasm-unsafe-eval: 번들 제목 함께 편집(Automerge, titleCrdt.ts)의 WebAssembly 컴파일만 허용(JS eval은 계속 막음)
  const scriptSrc = [
    "'self'",
    "'unsafe-inline'",
    "'wasm-unsafe-eval'",
    ...posthog,
    ...cloudflare.script,
  ];
  if (env.NODE_ENV === 'development') scriptSrc.push("'unsafe-eval'");

  const directives = [
    "default-src 'self'",
    `script-src ${scriptSrc.join(' ')}`,
    // 모션·라이브러리가 style 속성을 직접 씀
    "style-src 'self' 'unsafe-inline'",
    // 서버 사진 주소의 도메인이 정해지지 않아 https 전체(목 사진·업로드 미리보기는 self·blob)
    "img-src 'self' data: blob: https:",
    "font-src 'self'",
    "media-src 'self'",
    `connect-src ${["'self'", ws, wsStaging, sentry, ...posthog, ...cloudflare.connect, ...storage].filter(Boolean).join(' ')}`,
    "worker-src 'self' blob:",
    "frame-src 'none'",
    // 다른 사이트의 iframe 삽입 차단
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ];
  if (report && reportUri) directives.push(`report-uri ${reportUri}`);
  return directives.join('; ');
};

/** @param {Record<string, string | undefined>} env */
export const securityHeaders = (env) => [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  // 쓰지 않는 기기 권한 차단(사진 선택·저장은 쉘의 네이티브 기능)
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  },
  { key: 'Content-Security-Policy', value: buildCsp(env) },
];

// 초대 페이지는 주소에 초대 토큰이 있어 보고 주소 없이 덮어씀(같은 key는 뒤 항목이 적용)
// Cloudflare 분석도 막음(토큰이 든 주소가 방문 통계에 남지 않게, PostHog의 /invite/:token 가림과 같은 기준)
/** @param {Record<string, string | undefined>} env */
export const inviteSecurityHeaders = (env) => [
  {
    key: 'Content-Security-Policy',
    value: buildCsp(env, { report: false, cloudflareAnalytics: false }),
  },
];
