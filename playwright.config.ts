import { defineConfig, devices, type PlaywrightTestConfig } from '@playwright/test';

const adminBaseUrl = 'http://127.0.0.1:5173';
// 3000은 로컬 개발 서버가 쓰므로 비켜 둠
const webBaseUrl = 'http://127.0.0.1:3200';
// 배포된 주소를 주면 dev 서버 없이 그 주소에서 운영 스모크(e2e/production)만 실행
const productionBaseUrl = process.env.E2E_BASE_URL;
// 돌릴 앱(쉼표 구분 admin·web, CI가 바뀐 경로로 고름). 없으면 둘 다. 고른 앱의 서버만 띄움(어드민만 볼 때 웹 빌드를 건너뜀)
const apps = (process.env.E2E_APPS || 'admin,web').split(',');
if (!apps.every((app) => app === 'admin' || app === 'web')) {
  throw new Error(`E2E_APPS는 admin·web을 쉼표로 구분해 지정(받은 값: ${process.env.E2E_APPS})`);
}
const runs = (app: 'admin' | 'web') => apps.includes(app);

type Project = NonNullable<PlaywrightTestConfig['projects']>[number];
type WebServer = Extract<
  NonNullable<PlaywrightTestConfig['webServer']>,
  readonly unknown[]
>[number];

const adminProjects: Project[] = [
  {
    name: 'admin-chromium',
    testMatch: /admin\/.*\.spec\.ts/,
    use: { ...devices['Desktop Chrome'], baseURL: adminBaseUrl },
    // dev 서버가 첫 화면에서 디자인 시스템을 컴파일해 처음 그리는 데 오래 걸림(2026-12-01 로컬 첫 렌더 약 13.5초, 다시 불러오면 약 0.9초). web과 같은 기준
    timeout: 120_000,
    expect: { timeout: 30_000 },
  },
];

const webProjects: Project[] = [
  {
    // 사용자 앱은 WebView 화면이라 모바일 크기로 확인
    name: 'web-chromium',
    testMatch: /web\/.*\.spec\.ts/,
    use: { ...devices['Pixel 7'], baseURL: webBaseUrl },
    // dev 서버가 화면을 처음 열 때 컴파일하므로 CI의 첫 이동이 느림
    timeout: 120_000,
    expect: { timeout: 30_000 },
  },
  {
    // 앱 WebView의 iOS 엔진(WebKit)에서만 나는 레이스를 잡으려고 같은 spec을 iPhone으로 한 번 더
    name: 'web-webkit',
    testMatch: /web\/.*\.spec\.ts/,
    use: { ...devices['iPhone 15'], baseURL: webBaseUrl },
    timeout: 120_000,
    expect: { timeout: 30_000 },
  },
];

const adminServer: WebServer = {
  command: 'yarn workspace @app/admin dev --host 127.0.0.1 --port 5173 --strictPort',
  url: adminBaseUrl,
  reuseExistingServer: !process.env.CI,
  stdout: process.env.CI ? 'pipe' : 'ignore',
  stderr: 'pipe',
  timeout: 120_000,
};

const webServer: WebServer = {
  // 실제 백엔드 없이 MSW 가짜 서버로 화면 흐름만 확인. dev 서버는 화면을 처음 열 때 컴파일하며 새로 불러와 메모리 상태(입력 초안)가 사라지고
  // 느려서(2026-11-16 로컬: dev 6분·불안정 3개, 운영 빌드 23초·22개 통과) 가짜 서버를 켠 운영 빌드로 띄움. Sentry 업로드는 끔
  command:
    'yarn workspace @app/web build && yarn workspace @app/web exec next start --hostname 127.0.0.1 --port 3200',
  url: webBaseUrl,
  env: {
    NEXT_PUBLIC_API_MOCKING: 'enabled',
    // CI는 같은 PR의 Verify가 타입을 검사하므로 E2E 빌드에서는 생략
    NEXT_SKIP_TYPECHECK: process.env.CI ? 'true' : '',
    SENTRY_AUTH_TOKEN: '',
    NEXT_PUBLIC_SENTRY_DSN: '',
  },
  // 이미 떠 있는 서버는 MSW가 켜졌는지 알 수 없어 재사용하지 않음(포트가 쓰이고 있으면 오류)
  reuseExistingServer: false,
  stdout: process.env.CI ? 'pipe' : 'ignore',
  stderr: 'pipe',
  timeout: 300_000,
};

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  // 재시도 1회: 불안정한 테스트를 숨기지 않으면서 한 번의 일시 실패는 넘김(2회는 실패 시간만 늘림)
  retries: process.env.CI ? 1 : 0,
  // 러너 4코어에 코어 수만큼 워커 4개(가짜 DB는 브라우저마다 따로라 테스트끼리 섞이지 않음)
  // 로컬 CI 설정 2회 반복 232개 흔들림 0(2026-11-25), CI에서 느려지거나 흔들리면 3개로
  ...(process.env.CI ? { workers: 4 } : {}),
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: productionBaseUrl
    ? [
        {
          name: 'production-chromium',
          testMatch: /production\/.*\.spec\.ts/,
          use: { ...devices['Pixel 7'], baseURL: productionBaseUrl },
        },
      ]
    : [...(runs('admin') ? adminProjects : []), ...(runs('web') ? webProjects : [])],
  webServer: productionBaseUrl
    ? []
    : [...(runs('admin') ? [adminServer] : []), ...(runs('web') ? [webServer] : [])],
});
