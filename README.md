<div align="center">

<img src="https://github.com/user-attachments/assets/5552c02e-215f-4d34-8f69-1d2ea2c80cff" alt="BUNCH 앱 아이콘" width="120" />

<h1>BUNCH 번치</h1>

<p>함께한 순간이 모이는 곳</p>

<a href="https://app.bunch.kr"><img src="https://img.shields.io/badge/서비스-app.bunch.kr-111111?style=flat-square" alt="서비스 바로가기" /></a>

</div>

<br/>

<img width="100%" alt="BUNCH 포스터" src="https://github.com/user-attachments/assets/c11a6206-f04f-4294-b71b-bcbf8c1b05d5" />

#### 친구들과 각자 올리던 사진을 '우리' 이름으로 모아, 그날을 함께 하나의 기록으로 남기는 2~8명 친구 그룹 아카이브 서비스

같이 놀았는데 SNS에는 각자의 이야기만 남고, 함께 남기고 싶어도 마땅한 방법이 없고, "다음엔 여기 가자" 했던 곳은 금세 잊혀요.<br/>
번치는 자주 만나는 친구들이 그날을 함께 남기고, 다음 약속까지 이어 가도록 만들었어요.

- **번치** · 친구들과 함께 쓰는 그룹 계정이에요. 각자 찍은 사진이 한곳에 모여요.
- **번들** · 그날의 사진과 한마디를 멤버 모두가 함께 채워 하나의 게시물로 완성해요.
- **콕** · 피드에서 발견한 가고 싶은 곳을 콕해 두면, 번치 멤버 모두가 다시 꺼내 볼 수 있어요.

<br/>

## 목차

1. [주요 기능](#주요-기능)
2. [기술 스택](#기술-스택)
3. [주요 기술 결정](#주요-기술-결정)
4. [구조](#구조)
5. [시작하기](#시작하기)
6. [팀원](#팀원)

<br/>

## 주요 기능

### 번치 만들기·초대

만들고, 링크 하나로 초대하면 끝이에요

<img src="https://github.com/user-attachments/assets/e59abcf0-0f6a-4727-802c-74cc77ba6b17" alt="번치 만들기와 초대 링크 화면" width="100%" />

### 사진함

각자 찍은 사진이 날짜별로 한곳에 모여요

<img src="https://github.com/user-attachments/assets/86e287c6-38b6-498c-8745-1e3bb321f967" alt="멤버 칩과 날짜별 사진함 화면" width="100%" />

### 번들 만들기

같은 날 찍은 사진을 묶어 추천하고, 멤버 모두가 함께 하나의 번들을 채워요

<img src="https://github.com/user-attachments/assets/ec5e8ee6-f86e-42e6-b30c-e5d14c4f68d0" alt="추천 번들 화면" width="100%" />

### 피드

다른 번치의 번들 사이에서 친구들과 갈 곳을 발견해요

<img src="https://github.com/user-attachments/assets/3723a9eb-cf9a-440d-b512-346c6e684f78" alt="피드와 BUNCH SPOT 화면" width="100%" />

### 콕

가고 싶은 곳은 콕해 두면, 멤버들이 콕한 장소가 한곳에 모여요

<img src="https://github.com/user-attachments/assets/90a0bbff-8de9-4bef-857d-2927d964f00a" alt="멤버별 콕한 장소 목록 화면" width="100%" />

<br/>

## 기술 스택

<table>
  <tr>
    <th>분류</th>
    <th>기술</th>
  </tr>
  <tr>
    <td>Framework</td>
    <td>
      <img src="https://img.shields.io/badge/Next.js-000000?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js" />
      <img src="https://img.shields.io/badge/React-61DAFB?style=for-the-badge&logo=react&logoColor=black" alt="React" />
      <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
      <img src="https://img.shields.io/badge/React%20Compiler-61DAFB?style=for-the-badge&logo=react&logoColor=black" alt="React Compiler" />
    </td>
  </tr>
  <tr>
    <td>Admin</td>
    <td>
      <img src="https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite" />
      <img src="https://img.shields.io/badge/TanStack%20Router-FF4154?style=for-the-badge&logo=reactrouter&logoColor=white" alt="TanStack Router" />
    </td>
  </tr>
  <tr>
    <td>App</td>
    <td>
      <img src="https://img.shields.io/badge/Expo-000020?style=for-the-badge&logo=expo&logoColor=white" alt="Expo" />
      <img src="https://img.shields.io/badge/Expo%20Router-000020?style=for-the-badge&logo=expo&logoColor=white" alt="Expo Router" />
      <img src="https://img.shields.io/badge/React%20Native%20WebView-61DAFB?style=for-the-badge&logo=react&logoColor=black" alt="React Native WebView" />
      <img src="https://img.shields.io/badge/WebView%20Bridge-374151?style=for-the-badge" alt="WebView Bridge" />
    </td>
  </tr>
  <tr>
    <td>Styling</td>
    <td>
      <img src="https://img.shields.io/badge/Tailwind%20CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
      <img src="https://img.shields.io/badge/Tailwind%20Variants-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind Variants" />
      <img src="https://img.shields.io/badge/Storybook-FF4785?style=for-the-badge&logo=storybook&logoColor=white" alt="Storybook" />
    </td>
  </tr>
  <tr>
    <td>UI · Interaction</td>
    <td>
      <img src="https://img.shields.io/badge/Base%20UI-374151?style=for-the-badge" alt="Base UI" />
      <img src="https://img.shields.io/badge/overlay--kit-3182F6?style=for-the-badge" alt="overlay-kit" />
      <img src="https://img.shields.io/badge/SSGOI-374151?style=for-the-badge" alt="SSGOI" />
      <img src="https://img.shields.io/badge/Lottie-00DDB3?style=for-the-badge&logo=lottiefiles&logoColor=white" alt="Lottie" />
      <img src="https://img.shields.io/badge/Swiper-6332F6?style=for-the-badge&logo=swiper&logoColor=white" alt="Swiper" />
      <img src="https://img.shields.io/badge/dnd%20kit-374151?style=for-the-badge" alt="dnd kit" />
      <img src="https://img.shields.io/badge/Sonner-374151?style=for-the-badge" alt="Sonner" />
    </td>
  </tr>
  <tr>
    <td>Server State</td>
    <td>
      <img src="https://img.shields.io/badge/TanStack%20Query-FF4154?style=for-the-badge&logo=reactquery&logoColor=white" alt="TanStack Query" />
      <img src="https://img.shields.io/badge/ky-374151?style=for-the-badge" alt="ky" />
      <img src="https://img.shields.io/badge/Suspensive-374151?style=for-the-badge" alt="Suspensive" />
      <img src="https://img.shields.io/badge/Zod-3E67B1?style=for-the-badge&logo=zod&logoColor=white" alt="Zod" />
      <img src="https://img.shields.io/badge/OpenAPI%20TypeScript-6BA539?style=for-the-badge&logo=openapiinitiative&logoColor=white" alt="OpenAPI TypeScript" />
    </td>
  </tr>
  <tr>
    <td>Realtime · Collab</td>
    <td>
      <img src="https://img.shields.io/badge/STOMP-374151?style=for-the-badge" alt="STOMP" />
      <img src="https://img.shields.io/badge/Automerge-374151?style=for-the-badge" alt="Automerge" />
    </td>
  </tr>
  <tr>
    <td>Auth</td>
    <td>
      <img src="https://img.shields.io/badge/Kakao%20Login-FFCD00?style=for-the-badge&logo=kakao&logoColor=black" alt="Kakao Login" />
      <img src="https://img.shields.io/badge/Apple%20Login-000000?style=for-the-badge&logo=apple&logoColor=white" alt="Apple Login" />
      <img src="https://img.shields.io/badge/Google%20Login-4285F4?style=for-the-badge&logo=google&logoColor=white" alt="Google Login" />
    </td>
  </tr>
  <tr>
    <td>Monitoring</td>
    <td>
      <img src="https://img.shields.io/badge/Sentry-362D59?style=for-the-badge&logo=sentry&logoColor=white" alt="Sentry" />
      <img src="https://img.shields.io/badge/PostHog-F54E00?style=for-the-badge&logo=posthog&logoColor=white" alt="PostHog" />
      <img src="https://img.shields.io/badge/Web%20Vitals-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Web Vitals" />
    </td>
  </tr>
  <tr>
    <td>Test</td>
    <td>
      <img src="https://img.shields.io/badge/Vitest-6E9F18?style=for-the-badge&logo=vitest&logoColor=white" alt="Vitest" />
      <img src="https://img.shields.io/badge/Testing%20Library-E33332?style=for-the-badge&logo=testinglibrary&logoColor=white" alt="Testing Library" />
      <img src="https://img.shields.io/badge/MSW-FF6A33?style=for-the-badge&logo=mockserviceworker&logoColor=white" alt="MSW" />
      <img src="https://img.shields.io/badge/Playwright-2EAD33?style=for-the-badge&logo=playwright&logoColor=white" alt="Playwright" />
      <img src="https://img.shields.io/badge/Maestro-374151?style=for-the-badge" alt="Maestro" />
    </td>
  </tr>
  <tr>
    <td>Quality</td>
    <td>
      <img src="https://img.shields.io/badge/Chromatic-FC521F?style=for-the-badge&logo=chromatic&logoColor=white" alt="Chromatic" />
      <img src="https://img.shields.io/badge/Lighthouse%20CI-F44B21?style=for-the-badge&logo=lighthouse&logoColor=white" alt="Lighthouse CI" />
      <img src="https://img.shields.io/badge/axe--core-663399?style=for-the-badge" alt="axe-core" />
      <img src="https://img.shields.io/badge/SonarQube%20Cloud-126ED3?style=for-the-badge&logo=sonarqubecloud&logoColor=white" alt="SonarQube Cloud" />
      <img src="https://img.shields.io/badge/CodeQL-2F363D?style=for-the-badge&logo=github&logoColor=white" alt="CodeQL" />
    </td>
  </tr>
  <tr>
    <td>Deploy · CI</td>
    <td>
      <img src="https://img.shields.io/badge/Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white" alt="Vercel" />
      <img src="https://img.shields.io/badge/EAS-000020?style=for-the-badge&logo=expo&logoColor=white" alt="EAS" />
      <img src="https://img.shields.io/badge/GitHub%20Actions-2088FF?style=for-the-badge&logo=githubactions&logoColor=white" alt="GitHub Actions" />
    </td>
  </tr>
  <tr>
    <td>Tooling</td>
    <td>
      <img src="https://img.shields.io/badge/pnpm-F69220?style=for-the-badge&logo=pnpm&logoColor=white" alt="pnpm" />
      <img src="https://img.shields.io/badge/Turborepo-EF4444?style=for-the-badge&logo=turborepo&logoColor=white" alt="Turborepo" />
      <img src="https://img.shields.io/badge/Oxlint-1F2937?style=for-the-badge&logo=oxc&logoColor=white" alt="Oxlint" />
      <img src="https://img.shields.io/badge/Oxfmt-1F2937?style=for-the-badge&logo=oxc&logoColor=white" alt="Oxfmt" />
      <img src="https://img.shields.io/badge/Husky-374151?style=for-the-badge" alt="Husky" />
      <img src="https://img.shields.io/badge/Commitlint-000000?style=for-the-badge&logo=commitlint&logoColor=white" alt="Commitlint" />
    </td>
  </tr>
</table>

<br/>

## 주요 기술 결정

기술마다 고른 이유를 결정 기록으로 남겼어요. 전체 목록은 [결정 기록](docs/decisions/README.md)에서 볼 수 있어요.

| 결정            | 선택                                        | 이유                                                                                             | 기록                                                                                                                                                                                                              |
| --------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 저장소 구조     | pnpm workspace + Turborepo                  | 공용 패키지를 런타임 결합 없이 빌드타임에 묶어 한 릴리스 흐름으로 관리해요                       | [001](docs/decisions/records/001-build-time-integration.md) · [035](docs/decisions/records/035-pnpm-workspace.md)                                                                                                 |
| 앱              | Expo 쉘 + WebView                           | 화면은 웹 하나로 만들고, 사진 백그라운드 업로드처럼 네이티브만 할 수 있는 일은 쉘이 맡아요       | [033](docs/decisions/records/033-shell-background-photo-upload.md)                                                                                                                                                |
| UI 소유         | 디자인 시스템 core·web 구역                 | Figma 컴포넌트는 디자인 시스템에, 화면별 조합은 features에 둬서 경계를 지켜요                    | [010](docs/decisions/records/010-ui-in-design-system-composition-in-features.md)                                                                                                                                  |
| 시트·다이얼로그 | Base UI + overlay-kit                       | 포커스 가두기·닫기 같은 접근성 동작을 직접 만들지 않고 검증된 구현을 써요                        | [009](docs/decisions/records/009-confirm-dialog-base-ui.md) · [014](docs/decisions/records/014-bottom-sheet-base-ui-drawer.md)                                                                                    |
| 로딩·오류       | Suspensive 경계                             | 화면마다 반복하던 받는 중 38곳·다시 시도 20곳을 공용 경계 하나로 모았어요                        | [022](docs/decisions/records/022-suspensive-query-boundary.md)                                                                                                                                                    |
| 번들 공동 편집  | Automerge                                   | 서버와 같은 문서 형식으로 여러 명이 동시에 고친 제목을 병합하고, WASM은 편집 화면에서만 불러와요 | [025](docs/decisions/records/025-title-crdt-automerge.md)                                                                                                                                                         |
| 실시간 인증     | BFF 발급 연결 토큰                          | 인증 쿠키를 브라우저 JS에 노출하지 않고, 연결할 때마다 짧은 토큰으로 STOMP에 붙어요              | [024](docs/decisions/records/024-ws-token-bff-realtime-auth.md)                                                                                                                                                   |
| 화면 접근       | 서버 가입 상태 기반 가드                    | 브라우저에 저장한 값으로 통과시키지 않고 항상 서버가 준 상태로 판단해요                          | [019](docs/decisions/records/019-client-auth-gate.md)                                                                                                                                                             |
| 관리자 앱       | Vite SPA + 백엔드 직접 호출                 | 토큰은 백엔드의 httpOnly 쿠키로만 다루고 앱은 정적 파일로 배포해요                               | [041](docs/decisions/records/041-admin-direct-api.md)                                                                                                                                                             |
| 관측            | Sentry + PostHog                            | 오류는 Sentry, 제품 지표는 PostHog로 나누고 화면 녹화는 글자·입력값·사진을 모두 가려요           | [006](docs/decisions/records/006-web-sentry-error-monitoring.md) · [018](docs/decisions/records/018-web-posthog-product-analytics.md)                                                                             |
| 앱 E2E          | Maestro                                     | 시스템 탭 바와 WebView 안 요소를 같은 접근성 트리로 보고 쉘 핵심 흐름을 확인해요                 | [029](docs/decisions/records/029-maestro-shell-e2e.md)                                                                                                                                                            |
| 빌드·검사 속도  | Turbopack · Oxlint · Oxfmt · TS 7 타입 검사 | 번들·린트·포맷·타입 검사를 더 빠른 도구로 옮겼어요                                               | [038](docs/decisions/records/038-turbopack.md) · [037](docs/decisions/records/037-oxlint.md) · [021](docs/decisions/records/021-oxfmt-formatter.md) · [036](docs/decisions/records/036-typescript-7-typecheck.md) |

<br/>

## 구조

### 프론트엔드 아키텍처

<img src="https://github.com/user-attachments/assets/e2de95ef-5009-47a8-a62f-f6c567de0770" alt="BUNCH 프론트엔드 아키텍처: Vercel 블루그린 배포, 브라우저·WebView와 Next.js 서버(BFF), iOS 쉘, 외부 API 연결" width="100%" />

### 개발 흐름

<img src="https://github.com/user-attachments/assets/69fce306-8b0f-4cda-8acf-4a0877446f98" alt="BUNCH 개발 흐름: 이슈에서 배포까지, 로컬 검사, CI 품질 게이트, 디자인 토큰 동기화, AI 에이전트 하네스" width="100%" />

<details>
<summary>워크스페이스 구성</summary>
<br/>

| 경로                     | 역할                                  |
| ------------------------ | ------------------------------------- |
| `apps/web`               | Next.js App Router 사용자 웹          |
| `apps/admin`             | Vite + TanStack Router 관리자 앱      |
| `apps/landing`           | Next.js 정적 랜딩 페이지              |
| `apps/mobile-shell`      | Expo WebView 네이티브 쉘              |
| `packages/api-core`      | 공통 HTTP transport와 API 계약        |
| `packages/design-system` | 공용 React UI, 디자인 토큰, Storybook |
| `packages/bridge`        | web↔mobile-shell 타입 계약            |
| `packages/lint-config`   | 공용 oxlint 설정·자체 규칙            |
| `packages/ts-config`     | 공용 TypeScript 설정                  |
| `e2e`                    | Playwright E2E                        |
| `turbo/generators`       | 반복 scaffold 생성기                  |

</details>

<br/>

## 시작하기

Node.js 24와 pnpm 11(Corepack, `packageManager`)을 사용합니다. 환경 변수는 각 앱의 `.env.example`을 참고해 `.env.local`에 설정합니다.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

`pnpm dev`는 웹을 실행합니다. 관리자 앱은 `pnpm --filter @app/admin dev`로 실행합니다. 모바일 쉘은 루트 workspace 밖의 자체 pnpm workspace라 [모바일 앱 실행과 테스트](./docs/workflows/mobile-testing.md)를 따릅니다.

| 명령                                      | 역할                                             |
| ----------------------------------------- | ------------------------------------------------ |
| `pnpm verify`                             | 생성물·문서·경계·포맷·lint·타입·테스트·빌드 검증 |
| `pnpm e2e:install` / `pnpm e2e`           | E2E 브라우저 설치 및 테스트                      |
| `pnpm storybook`                          | 공용 UI 개발 환경 실행                           |
| `pnpm tokens:build` / `pnpm tokens:check` | 디자인 토큰 CSS 생성 및 동기화 검사              |

<details>
<summary>문서</summary>

- [문서 시작점](./docs/index.md)
- [모바일 쉘 구조](./docs/architecture/mobile-shell.md)
- [스타일과 디자인 토큰](./docs/architecture/styling-and-tokens.md)
- [기능 spec 작성](./docs/workflows/spec-writing.md)
- [오류 수집](./docs/decisions/records/006-web-sentry-error-monitoring.md)
- [Git 작업 흐름](./docs/conventions/git.md) · [CI](./docs/workflows/ci.md)
- [변경 범위별 검증](./docs/workflows/verification.md)
- [Agent 문서 라우팅](./AGENTS.md)

</details>

<br/>

## 팀원

<table>
  <tr>
    <th align="center">Frontend Lead</th>
    <th align="center">Frontend Developer</th>
  </tr>
  <tr>
    <td align="center"><img src="https://github.com/KyeongJooni.png" width="160" alt="이경준 프로필" /></td>
    <td align="center"><img src="https://github.com/Hyochan02.png" width="160" alt="진효찬 프로필" /></td>
  </tr>
  <tr>
    <td align="center"><a href="https://github.com/KyeongJooni">이경준</a></td>
    <td align="center"><a href="https://github.com/Hyochan02">진효찬</a></td>
  </tr>
</table>

<a href="https://app.bunch.kr"><img width="100%" alt="BUNCH 서비스 바로가기" src="https://github.com/user-attachments/assets/2c543d38-1b20-4dc3-b037-5870649d5725" /></a>

## License

Copyright (c) 2026 BUNCH. All rights reserved.

이 저장소는 열람만 허용하며, 코드와 디자인 자산의 복제·수정·배포·재사용을 허용하지 않습니다.
