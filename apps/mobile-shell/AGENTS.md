# Mobile Shell Workspace

Root `AGENTS.md`와 `docs/architecture/mobile-shell.md`를 먼저 따른다. 이 문서는 Expo 기반 네이티브 쉘의 추가 경계만 정의한다.

## 이 워크스페이스의 성격

- 이 앱은 화면을 직접 그리지 않는다. `react-native-webview`로 `apps/web`(Next.js)을 그대로 열고, 카메라·푸시·공유 같은 네이티브 기능만 `packages/bridge`를 통해 제공한다.
- 화면을 RN으로 다시 만드는 "진짜 네이티브 앱" 패턴은 지금 범위가 아니다. 예외는 iOS 시스템 탭 바, iOS 26 플로팅 버튼(결정 기록 `docs/decisions/records/026-native-glass-floating-button.md`), 첫 화면 WebView 뒤의 로그인 배경 영상(결정 기록 `docs/decisions/records/028-native-login-background-video.md`), 네이티브 플로팅 버튼이 떠 있는 탭 화면의 토스트(결정 기록 `docs/decisions/records/030-native-toast-on-floating-screens.md`), 사진함 업로드 진행을 보이는 Live Activity(다이나믹 아일랜드·잠금 화면, 결정 기록 `docs/decisions/records/033-shell-background-photo-upload.md`) 다섯이다. 이를 위해 expo-router(`app/`)로 첫 화면(WebView 하나)과 탭 화면(탭마다 WebView)을 나눈다(결정 기록 `docs/decisions/records/012-ios-system-tab-bar.md`). 그 밖의 WebView 밖 네이티브 UI는 실제로 필요해지기 전까지 추가하지 않는다.

## 폴더 구조

- 루트에는 Expo 진입점(`index.ts`)과 설정(`app.json`, `app.config.js`, `eas.json`, `metro.config.js`, `tsconfig.json`, `package.json`, `pnpm-workspace.yaml`)만 둔다. 로컬 네이티브 모듈은 `modules/`, 쉘 E2E는 `maestro/`에 둔다. 화면 route는 `app/`(expo-router)에 둔다.
- 런타임 코드와 테스트는 `src/`에 둔다. 기능별 파일 묶음은 기능 폴더에 함께 두며, WebView 공통 설정과 bridge는 `src/web-view/`, 탭 정의·아이콘·저장소는 `src/tabs/`, 사진 선택·업로드(백그라운드 전송·Live Activity 포함)·저장은 `src/photos/`, 푸시는 `src/push/`, 소셜 로그인은 `src/social-login/`이 소유한다. 초대 링크는 `src/links/`, 클립보드는 `src/clipboard/`, 오류 수집은 `src/sentry/`가 소유한다. 파일이 둘 이상인 기능은 폴더로 묶고, 파일 하나짜리(`screen-switch`, `permissions`, `app-version`, `reduced-motion`)만 `src/` 바로 아래에 둔다. 테스트는 대상 파일 옆에 `*.test.mjs`로 두면 `pnpm test`가 모두 실행한다. `scripts/`에는 빌드·개발용 CLI 스크립트(`ios-sync.mjs`, `e2e-ios-build.mjs`)를 둔다.

## 패키지 매니저 예외

- 저장소 전체가 **pnpm**을 쓰고, 이 폴더는 Expo 설정(`allowBuilds`·자체 lockfile)이 따로라 루트 workspace 밖의 자체 pnpm workspace다 — `docs/decisions/records/035-pnpm-workspace.md`를 확인한다.
- 루트 `pnpm-workspace.yaml`의 `packages`에서 명시적으로 제외한다. 의존성 설치는 이 폴더 안에서 `pnpm install`로 따로 한다.
- `packages/bridge`는 `file:../../packages/bridge`로 참조한다. `packages/bridge`를 수정하면 여기서 `pnpm install`을 다시 실행해 반영한다.

## Expo 관련 주의

- Expo는 SDK 버전마다 API가 바뀐다. 작업 전에 `package.json`의 `expo` 메이저 버전을 확인하고, 필요하면 해당 버전의 공식 문서(`https://docs.expo.dev/versions/v<major>.0.0/`)를 확인한다. 기억에 의존해 구현하지 않는다.
- 네이티브 모듈을 추가할 때는 `pnpm add`로 직접 추가하지 않고 `pnpm exec expo install <package> --pnpm`을 쓴다(`docs/architecture/mobile-shell.md`) — 설치된 SDK와 호환되는 버전을 Expo가 직접 골라준다.
- `ios/`, `android/` 디렉터리가 없으면 Continuous Native Generation 대상이다. 직접 만들거나 수정하지 않고 `app.json`과 config plugin으로 네이티브 동작을 구성한다.

## 검증

- `pnpm test`와 `pnpm exec tsc --noEmit`을 실행한다(CI `mobile-shell.yml`과 같음). eslint 설정이 없어 lint는 돌리지 않는다(2026-11-24 확인).
- WebView가 가리키는 `apps/web` URL은 환경변수로 관리하고 repo에 실제 배포 주소를 하드코딩하지 않는다.
