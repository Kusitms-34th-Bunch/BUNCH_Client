import { describe, expect, it } from 'vitest';
import {
  buildCsp,
  inviteSecurityHeaders,
  securityHeaders,
  sentryCspReportUri,
} from './securityHeaders.mjs';

const DSN = 'https://abc123@o1.ingest.us.sentry.io/4500';

describe('sentryCspReportUri', () => {
  it('DSN에서 보고 주소를 계산한다', () => {
    expect(sentryCspReportUri(DSN, 'production')).toBe(
      'https://o1.ingest.us.sentry.io/api/4500/security/?sentry_key=abc123&sentry_environment=production',
    );
  });

  it('형식이 틀린 DSN이면 주소를 만들지 않는다', () => {
    expect(sentryCspReportUri('not-a-url')).toBeUndefined();
    expect(sentryCspReportUri('https://o1.ingest.us.sentry.io/4500')).toBeUndefined();
  });
});

describe('buildCsp', () => {
  it('WS·Sentry·PostHog 출처를 connect-src에 넣고 보고 주소를 붙인다', () => {
    const csp = buildCsp({
      NEXT_PUBLIC_SENTRY_DSN: DSN,
      NEXT_PUBLIC_WS_URL: 'wss://api.bunch.example/ws',
    });
    expect(csp).toContain(
      "connect-src 'self' wss://api.bunch.example https://o1.ingest.us.sentry.io https://us.i.posthog.com https://us-assets.i.posthog.com",
    );
    expect(csp).toContain(
      "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://us.i.posthog.com",
    );
    // Cloudflare Web Analytics(프록시가 넣는 스크립트·수집 주소)
    expect(csp).toMatch(/script-src [^;]*https:\/\/static\.cloudflareinsights\.com/);
    expect(csp).toMatch(/connect-src [^;]*https:\/\/cloudflareinsights\.com/);
    expect(csp).toContain('report-uri https://o1.ingest.us.sentry.io/api/4500/security/');
    expect(csp).not.toContain("'unsafe-eval'");
  });

  it('TestFlight 테스터용 개발 WS 출처도 connect-src에 넣는다(#581)', () => {
    const csp = buildCsp({
      NEXT_PUBLIC_WS_URL: 'wss://api.bunch.example/ws',
      NEXT_PUBLIC_WS_URL_STAGING: 'wss://dev.bunch.example/ws',
    });
    expect(csp).toContain("connect-src 'self' wss://api.bunch.example wss://dev.bunch.example ");
  });

  it('환경 변수가 없으면 같은 출처와 PostHog 기본 호스트만 허용하고 보고 주소를 빼며, 개발에서만 eval을 허용한다', () => {
    const csp = buildCsp({ NODE_ENV: 'development' });
    expect(csp).toContain(
      "connect-src 'self' https://us.i.posthog.com https://us-assets.i.posthog.com",
    );
    expect(csp).not.toContain('report-uri');
    expect(csp).toContain("'unsafe-eval'");
  });

  it('사진을 직접 올리는 R2 저장소는 늘 허용하고, 가짜 저장소는 가짜 서버 빌드에서만 허용한다(#798)', () => {
    const r2 =
      /connect-src [^;]*https:\/\/67e6dbcbc1d362cf8d959c8b3131593f\.r2\.cloudflarestorage\.com/;
    const mock = /connect-src [^;]*https:\/\/storage\.bunch\.test/;
    expect(buildCsp({})).toMatch(r2);
    expect(buildCsp({})).not.toMatch(mock);
    expect(buildCsp({ NEXT_PUBLIC_API_MOCKING: 'enabled' })).toMatch(mock);
  });
});

it('CSP 전체를 강제하고 iframe 삽입 차단을 함께 둔다', () => {
  const headers = securityHeaders({ NEXT_PUBLIC_SENTRY_DSN: DSN });
  const enforced = headers.find((h) => h.key === 'Content-Security-Policy')?.value;
  expect(enforced).toContain("default-src 'self'");
  expect(enforced).toContain("frame-ancestors 'none'");
  expect(enforced).toContain('report-uri ');
  expect(headers.map((h) => h.key)).not.toContain('Content-Security-Policy-Report-Only');
  expect(headers.map((h) => h.key)).toContain('X-Content-Type-Options');
});

it('초대 페이지 CSP는 토큰이 든 주소가 보고되지 않게 보고 주소를 뺀다', () => {
  const [header] = inviteSecurityHeaders({ NEXT_PUBLIC_SENTRY_DSN: DSN });
  // 같은 key라 초대 경로 응답의 CSP를 이 값으로 덮어씀
  expect(header?.key).toBe('Content-Security-Policy');
  expect(header?.value).not.toContain('report-uri');
  expect(header?.value).toContain("default-src 'self'");
  expect(header?.value).not.toContain('cloudflareinsights');
});
