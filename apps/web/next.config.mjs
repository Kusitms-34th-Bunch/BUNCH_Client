import { withSentryConfig } from '@sentry/nextjs/config';
import { networkInterfaces } from 'node:os';
import { inviteSecurityHeaders, securityHeaders } from './src/shared/config/securityHeaders.mjs';

// React DevTools MCP(react-devtools-cdt-mcp): webpack 개발 서버(`pnpm dev:mcp`)에서만 클라이언트 진입점 맨 앞에 넣음
// Turbopack은 진입점을 바꾸는 설정이 없어 평소 dev·build는 Turbopack, MCP를 쓸 때만 webpack(결정 038)
// Next 개발 도구 화면이 자기 react-dom을 앱보다 먼저 hook에 연결해서, 그보다 먼저 붙어야 컴포넌트 도구가 동작함
// (instrumentation-client는 그 뒤에 실행돼 늦음, docs/agent/react-devtools-mcp.md)
const REACT_DEVTOOLS_MCP = 'react-devtools-cdt-mcp/register';
const withReactDevtoolsMcp = (entry) =>
  Array.isArray(entry)
    ? [REACT_DEVTOOLS_MCP, ...entry]
    : Array.isArray(entry?.import)
      ? { ...entry, import: [REACT_DEVTOOLS_MCP, ...entry.import] }
      : entry;

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactCompiler: true,
  // CI는 앞 단계(tsc, TS 7)에서 타입 검사를 하므로 빌드 안의 검사(TS 6)를 건너뜀. 배포 빌드는 이 값이 없어 그대로 검사(결정 036)
  typescript: { ignoreBuildErrors: process.env.NEXT_SKIP_TYPECHECK === 'true' },
  // next dev가 AGENTS.md에 넣는 안내 블록 끄기(저장소 agent 문서는 docs/·AGENTS.md 라우팅이 정본)
  agentRules: false,
  // 폰에서 dev 서버를 열 때 /_next 개발 리소스 차단 방지: VS Code 포트 포워딩(dev tunnels), 개발 PC의 실제 LAN IPv4(앱 쉘·Expo Go)
  // `192.168.*.*` 같은 패턴은 `192.168.evil.com` 도메인과도 맞아서 실제 주소만 허용
  allowedDevOrigins: [
    '*.devtunnels.ms',
    '**.devtunnels.ms',
    ...Object.values(networkInterfaces())
      .flat()
      .flatMap((net) => (net && net.family === 'IPv4' && !net.internal ? [net.address] : [])),
  ],
  // 미설정이어도 빈 값으로 빌드 시점에 확정해 꺼진 빌드의 MSW 코드 제외(상수 조건 제거)
  env: {
    NEXT_PUBLIC_API_MOCKING: process.env.NEXT_PUBLIC_API_MOCKING ?? '',
    // 쿼리 캐시 저장본의 버전(배포마다 달라 이전 배포의 저장본을 버림). Vercel은 커밋, 그 밖은 서버를 켠 시각
    NEXT_PUBLIC_APP_BUILD: process.env.VERCEL_GIT_COMMIT_SHA ?? String(Date.now()),
  },
  // public/의 이미지·영상은 이름에 해시가 없어(같은 이름으로 교체) 하루만 캐시하고 그 뒤 일주일은 받아 둔 것을 쓰며 뒤에서 확인(#534)
  // 지정하지 않으면 매번 다시 확인해 다시 방문할 때마다 파일마다 요청이 한 번씩 나감
  headers: async () => [
    // 보안 헤더는 모든 응답에(#558, src/shared/config/securityHeaders.mjs)
    { source: '/:path*', headers: securityHeaders(process.env) },
    { source: '/invite/:path*', headers: inviteSecurityHeaders(process.env) },
    ...['/images/:path*', '/videos/:path*', '/icons/:path*'].map((source) => ({
      source,
      headers: [
        { key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' },
      ],
    })),
  ],
  // 앱 열기 도메인(open.bunch.kr): 초대 진입 페이지의 「초대장 확인하기」가 다른 도메인으로 넘겨 유니버셜 링크가 앱을 열게 함(같은 도메인 안 이동으로는 열리지 않음)
  // 앱이 있으면 iOS가 요청 전에 앱을 열고, 여기까지 오면 앱이 없는 것이라 화면 없이 곧바로 App Store로 보냄(흰 화면 없이 진입 페이지가 남은 채 이동)
  // 연결 파일(/.well-known/apple-app-site-association)은 리다이렉트하면 Apple이 받지 않아 /invite만 보냄. 값은 src/shared/constants/site.ts와 같음
  // 그 밖의 경로는 이 도메인에 화면(로그인 등)이 하나 더 생기지 않게 운영 주소로 보냄. 호스트 값은 정규식이라 점을 이스케이프
  redirects: async () => [
    {
      source: '/invite/:path*',
      has: [{ type: 'host', value: 'open\\.bunch\\.kr' }],
      destination: 'https://apps.apple.com/app/id6834488511',
      permanent: false,
    },
    {
      source: '/:path((?!\\.well-known/).*)',
      has: [{ type: 'host', value: 'open\\.bunch\\.kr' }],
      destination: 'https://app.bunch.kr/:path',
      permanent: false,
    },
  ],
  turbopack: {
    // msw/browser는 node 조건 export가 없어 서버 렌더 컴파일에서 빈 모듈로 대체(webpack 설정의 msw/browser: false와 같은 역할)
    // browser 경로는 msw exports['./browser'].default와 같은 파일. msw를 올릴 때 경로가 그대로인지 확인
    resolveAlias: {
      'msw/browser': {
        browser: 'msw/lib/browser/index.js',
        default: './src/mocks/mswBrowserServerStub.ts',
      },
    },
  },
  // webpack 설정은 `pnpm dev:mcp`(next dev --webpack)에서만 쓰임
  webpack: (config, { isServer, dev }) => {
    // msw/browser는 node 조건에서 export가 막혀 서버 번들은 빈 모듈로 대체(브라우저에서만 실행)
    if (isServer) config.resolve.alias = { ...config.resolve.alias, 'msw/browser': false };
    if (dev && !isServer) {
      const originalEntry = config.entry;
      config.entry = async () => {
        const entries = await originalEntry();
        return { ...entries, 'main-app': withReactDevtoolsMcp(entries['main-app']) };
      };
    }
    return config;
  },
};

export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG ?? 'bunch-01',
  project: process.env.SENTRY_PROJECT ?? 'javascript-nextjs',
  silent: true,
  telemetry: false,
  // 성능 추적(tracing)은 쓰지 않아(결정 기록 006) SDK의 추적·디버그 코드를 번들에서 뺌(#534). 추적을 켜게 되면 excludeTracing을 지움
  bundleSizeOptimizations: { excludeTracing: true, excludeDebugStatements: true },
  sourcemaps: {
    disable: !process.env.SENTRY_AUTH_TOKEN,
    deleteSourcemapsAfterUpload: true,
  },
});
