import { defineConfig, devices, type PlaywrightTestConfig } from '@playwright/test';

// 5173은 로컬 개발 서버가 쓰므로 비켜 둠(켜 둔 채로 E2E 실행 가능)
const adminBaseUrl = 'http://127.0.0.1:5273';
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
// 시각 비교(e2e/visual)만 돌림: design-system 스토리와 조합된 화면(폰·태블릿). 기존 E2E 프로젝트는 빼고(pnpm e2e:visual)
const visual = process.env.E2E_VISUAL === '1';
// design-system 스토리 접근성 검사만 돌림(Storybook 정적 빌드만 띄움, pnpm e2e:storybook-a11y)
const storybookA11y = process.env.E2E_STORYBOOK_A11Y === '1';
const storybookBaseUrl = 'http://127.0.0.1:6106';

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

// 화면 크기만 바꾸고 엔진은 chromium 하나(기준 이미지를 한 벌로). 터치 기기로 띄워 태블릿 변형(pointer: coarse)이 켜지게
// 동작 줄이기로 전환·Lottie를 멈춤 장면에 두고, 시각·언어를 고정
const visualUse = (width: number, height: number, baseURL = webBaseUrl) => ({
  ...devices['Desktop Chrome'],
  viewport: { width, height },
  deviceScaleFactor: 1,
  isMobile: true,
  hasTouch: true,
  reducedMotion: 'reduce' as const,
  locale: 'ko-KR',
  timezoneId: 'Asia/Seoul',
  baseURL,
});

const visualProjects: Project[] = [
  {
    name: 'visual-storybook',
    testMatch: /visual\/storybook\.spec\.ts/,
    use: visualUse(393, 852, storybookBaseUrl),
  },
  {
    name: 'visual-phone',
    testMatch: /visual\/screens\.spec\.ts/,
    use: visualUse(393, 852),
    timeout: 120_000,
  },
  {
    // iPad Pro 13 세로(CSS px)
    name: 'visual-tablet',
    testMatch: /visual\/screens\.spec\.ts/,
    use: visualUse(1032, 1376),
    timeout: 120_000,
  },
];

const storybookA11yProjects: Project[] = [
  {
    name: 'storybook-a11y',
    testMatch: /storybook\/a11y\.spec\.ts/,
    use: { ...devices['Desktop Chrome'], baseURL: storybookBaseUrl },
  },
];

const adminServer: WebServer = {
  command: 'pnpm --filter @app/admin dev --host 127.0.0.1 --port 5273 --strictPort',
  url: adminBaseUrl,
  // 요청은 테스트가 흉내 냄. 개발자의 .env.local 대신 고정 값(같은 출처, 가짜 카카오 키)
  env: { API_BASE_URL: '', VITE_API_BASE_URL: '', VITE_KAKAO_JS_KEY: 'e2e' },
  // 떠 있는 서버는 위 고정 값으로 띄웠는지 알 수 없어 재사용하지 않음(포트가 쓰이고 있으면 오류)
  reuseExistingServer: false,
  stdout: process.env.CI ? 'pipe' : 'ignore',
  stderr: 'pipe',
  timeout: 120_000,
};

const webServer: WebServer = {
  // 실제 백엔드 없이 MSW 가짜 서버로 화면 흐름만 확인. dev 서버는 화면을 처음 열 때 컴파일하며 새로 불러와 메모리 상태(입력 초안)가 사라지고
  // 느려서(2026-11-16 로컬: dev 6분·불안정 3개, 운영 빌드 23초·22개 통과) 가짜 서버를 켠 운영 빌드로 띄움. Sentry 업로드는 끔
  command:
    'pnpm --filter @app/web build && pnpm --filter @app/web exec next start --hostname 127.0.0.1 --port 3200',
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

// design-system Storybook 정적 빌드(pnpm e2e:visual이 먼저 만듦)를 그대로 띄움
const storybookServer: WebServer = {
  command:
    'pnpm --filter @app/design-system exec vite preview --outDir storybook-static --host 127.0.0.1 --port 6106 --strictPort',
  url: storybookBaseUrl,
  // 떠 있는 옛 빌드를 쓰면 스토리 목록(새 index.json)과 화면이 어긋나 재사용하지 않음
  reuseExistingServer: false,
  stdout: 'ignore',
  stderr: 'pipe',
  timeout: 60_000,
};

export default defineConfig({
  testDir: './e2e',
  expect: {
    toHaveScreenshot: {
      // 기준 이미지는 OS별 폴더(글꼴 렌더링이 달라 맥·리눅스가 섞이면 늘 다름). 커밋은 CI와 같은 linux만(.gitignore)
      pathTemplate: '{testDir}/visual/__screenshots__/{platform}/{projectName}/{arg}{ext}',
      // 글자 가장자리 안티에일리어싱 정도만 허용(픽셀의 0.1%)
      maxDiffPixelRatio: 0.001,
    },
  },
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  // 재시도 1회: 불안정한 테스트를 숨기지 않으면서 한 번의 일시 실패는 넘김(2회는 실패 시간만 늘림)
  // 시각 비교는 재시도하지 않음(다시 찍어 통과하면 흔들리는 화면을 숨김)
  retries: process.env.CI && !visual ? 1 : 0,
  // 러너 4코어에 코어 수만큼 워커 4개(가짜 DB는 브라우저마다 따로라 테스트끼리 섞이지 않음)
  // 로컬 CI 설정 2회 반복 232개 흔들림 0(2026-11-25), CI에서 느려지거나 흔들리면 3개로
  ...(process.env.CI ? { workers: 4 } : {}),
  // 시각 비교는 expected·actual·diff를 보려고 CI에서도 HTML 리포트를 남김
  reporter: process.env.CI
    ? visual
      ? [['github'], ['html', { open: 'never' }]]
      : 'github'
    : 'list',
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
    : storybookA11y
      ? storybookA11yProjects
      : visual
        ? visualProjects
        : [...(runs('admin') ? adminProjects : []), ...(runs('web') ? webProjects : [])],
  webServer: productionBaseUrl
    ? []
    : storybookA11y
      ? [storybookServer]
      : visual
        ? [webServer, storybookServer]
        : [...(runs('admin') ? [adminServer] : []), ...(runs('web') ? [webServer] : [])],
});
