# Decisions

구조, 라이브러리, workspace 경계, 데이터 처리처럼 이후 작업의 선택을 제한하는 결정만 기록한다.

- 단순 구현, 오타, 일회성 UI 조정은 기록하지 않는다.
- `records/NNN-short-title.md` 형식으로 새 파일을 만든다.
- 배경, 결정, 대안, 결과, 검증 또는 후속 작업을 적는다.
- 어떤 조건이 생기면 이 결정을 다시 검토할지 함께 적는다. 현재 선택을 영구 규칙처럼 취급하지 않는다.
- 기록 전에 셋 다 맞는지 본다. 이후 여러 작업에 영향을 주는가, 합리적인 대안 사이에서 고른 것인가, 바꾸려면 여러 파일·사용처를 함께 검토해야 하는가.
- 문서 맨 위에 상태(`proposed`, `accepted`, `superseded`, `rejected`)를 적는다. `accepted`는 결정됐다는 뜻이지 구현됐다는 뜻이 아니므로, 코드에 아직 없으면 `구현 상태(YYYY-MM-DD 확인): 미구현`과 후속 작업 위치를 함께 적는다.
- 결정이 바뀌면 기존 기록을 지우지 않는다. 옛 기록은 `superseded`로 바꾸고 대체 기록을 링크한 뒤, 새 기록에 무엇이 왜 바뀌었는지 적는다.

## 현재 결정

- [001: 빌드타임 모노레포 통합 유지](./records/001-build-time-integration.md)
- [002: Yarn PnP workspace 설치 방식 유지](./records/002-yarn-pnp-workspace-installation.md) (superseded)
- [003: apps/mobile-shell은 Yarn PnP 예외로 pnpm을 쓴다](./records/003-mobile-shell-pnpm-exception.md) (superseded)
- [004: apps/admin은 scaffold로 유지하고 기능 개발은 보류한다](./records/004-admin-deferred.md) (031로 대체)
- [005: 작업은 develop으로 모으고 main은 프로덕션용으로 둔다](./records/005-branch-strategy.md)
- [006: 웹 오류 수집에 Sentry를 사용한다](./records/006-web-sentry-error-monitoring.md)
- [007: 로그인·온보딩 API 계약 확정 후 MSW를 도입한다](./records/007-msw-adoption-after-api-contract.md)
- [008: Toast는 sonner에 알림 동작을 맡기고 모양은 디자인 시스템이 입힌다](./records/008-toast-sonner.md)
- [009: 확인 Dialog의 모달 동작은 Base UI에 맡긴다](./records/009-confirm-dialog-base-ui.md)
- [010: UI 컴포넌트는 디자인 시스템(core·web 구역)에, 조합은 features에 둔다](./records/010-ui-in-design-system-composition-in-features.md)
- [011: 하단 내비게이션의 글라스 효과는 플랫폼별로 나눠 구현한다](./records/011-bottom-navigation-glass-by-platform.md) (iOS 부분은 012로 대체)
- [012: iOS 쉘의 하단 탭은 시스템 탭 바를 쓰고 탭마다 WebView를 둔다](./records/012-ios-system-tab-bar.md)
- [013: Pretendard는 직접 호스팅하고, 앱 화면은 한 파일·처음 오는 웹 화면은 동적 서브셋을 쓴다](./records/013-pretendard-self-hosting.md)
- [014: 바텀시트의 모달 동작은 Base UI Drawer에 맡긴다](./records/014-bottom-sheet-base-ui-drawer.md)
- [015: 사진 상세의 스와이프·확대는 Swiper(Zoom·Keyboard·A11y 모듈)로 처리한다](./records/015-photo-detail-swiper.md)
- [016: 사진을 끌어 날짜 섹션을 옮기는 동작은 @dnd-kit(core·sortable)으로 처리한다](./records/016-photo-drag-dnd-kit.md)
- [017: 하단 탭 전환은 웹과 iOS 앱 모두 80ms 크로스페이드로 한다](./records/017-tab-switch-crossfade.md)
- [018: 웹 제품 분석에 PostHog를 쓰고 화면 녹화는 모두 가린 채로만 한다](./records/018-web-posthog-product-analytics.md)
- [019: 화면 접근 제어는 `(app)` layout의 클라이언트 가드가 서버의 가입 상태로 한다](./records/019-client-auth-gate.md)
- [020: 토스트 위치는 화면 요소의 앵커로 정하고, 화면 이동 뒤 토스트는 도착 화면에서 띄운다](./records/020-toast-anchor-position.md)
- [021: 포맷터는 Prettier 대신 oxfmt를 쓴다](./records/021-oxfmt-formatter.md)
- [022: 데이터 없이 그릴 수 없는 화면의 받는 중·실패는 Suspensive 경계로 모은다](./records/022-suspensive-query-boundary.md)
- [023: 운영 서버의 로그인 뒤 화면 Lighthouse 측정 방식](./records/023-production-signed-in-lighthouse.md) (proposed)
- [024: 실시간(STOMP) 인증은 BFF가 발급받은 연결용 토큰을 브라우저에 한 번 전달한다](./records/024-ws-token-bff-realtime-auth.md)
- [025: 번들 제목은 Automerge 문서로 병합하고 WASM은 초안 화면에서만 불러온다](./records/025-title-crdt-automerge.md)
- [026: iOS 26 쉘의 플로팅 버튼은 네이티브 Liquid Glass로 그린다](./records/026-native-glass-floating-button.md) (proposed)
- [027: 번들 위치 검색은 웹 BFF가 카카오 로컬 API를 대신 호출한다](./records/027-kakao-place-search-bff.md) (accepted)
- [028: iOS 쉘의 로그인 배경 영상은 네이티브로 재생한다](./records/028-native-login-background-video.md) (proposed)
- [029: 앱 쉘 핵심 흐름은 Maestro로 iOS 시뮬레이터에서 확인한다](./records/029-maestro-shell-e2e.md) (proposed)
- [030: 네이티브 플로팅 버튼이 떠 있는 화면의 토스트는 쉘이 네이티브로 띄운다](./records/030-native-toast-on-floating-screens.md) (proposed)
- [031: apps/admin 기능 개발 보류를 해제하고 운영 도구로 개발한다](./records/031-admin-resumed.md)
- [032: 사진함에서 연 사진 상세는 사진함을 유지한 채 위에 겹쳐 띄운다](./records/032-photo-detail-overlay.md) (proposed)
- [033: 사진함 업로드 전송은 iOS 쉘이 백그라운드로 맡고, 진행은 Live Activity로 보인다](./records/033-shell-background-photo-upload.md) (proposed)
- [034: 어드민 서버 상태(query)는 feature가 아니라 도메인 폴더에 둔다](./records/034-admin-queries-by-resource.md) (accepted)
- [035: 저장소 전체를 pnpm workspace로 통일](./records/035-pnpm-workspace.md) (accepted)
- [036: 타입 검사 CLI만 TypeScript 7로 돌린다](./records/036-typescript-7-typecheck.md) (accepted)
- [037: lint를 ESLint에서 oxlint로 옮긴다](./records/037-oxlint.md) (accepted)
- [038: web 번들러를 webpack에서 Turbopack으로 바꾼다](./records/038-turbopack.md) (accepted)
- [039: 어드민은 SPA를 유지하고 Vercel 함수 BFF로 인증·API를 잇는다](./records/039-admin-bff-on-vercel.md) (041로 대체)
- [040: 어드민 폼에 react-hook-form을 넣지 않고, 여러 칸을 함께 보는 검사는 zod 스키마로 적는다](./records/040-admin-form-without-rhf.md) (accepted)
- [041: 어드민은 BFF 없이 백엔드를 직접 부르고, 장소 검색은 카카오 JavaScript SDK를 쓴다](./records/041-admin-direct-api.md) (accepted)
- [042: 랜딩 페이지는 apps/landing으로 나누고, 모션은 GSAP·Lenis·three.js·WebP 프레임으로 만든다](./records/042-landing-workspace-and-motion-stack.md) (accepted)
