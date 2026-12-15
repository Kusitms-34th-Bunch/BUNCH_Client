# 039: 어드민은 SPA를 유지하고 Vercel 함수 BFF로 인증·API를 잇는다

- 상태: superseded([041](./041-admin-direct-api.md)로 대체, 2026-12-14. BFF 코드는 삭제)
- 기록일: 2026-12-03
- 관련: [031: apps/admin 기능 개발 보류를 해제하고 운영 도구로 개발한다](./031-admin-resumed.md)의 「인증·API 연동 방식은 별도 결정」과 재검토 조건
- 구현 상태(2026-12-03 #706 확인): BFF(`apps/admin/server/bff.ts`)·Vercel 함수 진입점(`apps/admin/api/bff.ts`)·로컬 Vite 연결·로그인·로그아웃·내 정보·접근 제어를 만들었다. 운영 배포 workflow(`.github/workflows/admin-deploy.yml`)와 도메인 연결 절차는 #721에서 만들었다(`docs/workflows/admin-deployment.md`).

## 배경

031은 인증 방식을 백엔드 답을 보고 정하기로 했다. 후보는 두 가지였다.

- **A:** 백엔드가 어드민 경로에만 httpOnly 쿠키를 주고 CORS·CSRF를 맞춘다(프론트 서버 없음).
- **B:** 백엔드는 그대로 두고 어드민에 BFF를 둔다.

2026-12-03 확인한 백엔드는 A가 아니다.

- 로그인 API(`POST /api/v1/admin/auth/login`)는 토큰을 응답 본문(Bearer)으로만 준다. 1시간 동안 요청이 없으면 만료되고 재발급 API는 없다.
- 개발 서버가 어드민 주소(`localhost:5173`, `admin.bunch.kr`)에서 오는 사전 확인 요청(OPTIONS)에 401로 답하고 허용 헤더를 주지 않는다. 브라우저에서 어드민 API를 바로 부를 수 없다.
- 어드민 로그인 화면 보안 리뷰(2026-12-01) 때 「토큰을 `localStorage`·`sessionStorage`·JS가 읽는 쿠키에 두지 않는다」로 정했다.

## 결정

- 어드민은 Vite + TanStack Router SPA를 유지하고, 같은 출처의 `/api/*`에 BFF를 둔다(B).
- BFF는 Web 표준 `Request → Response` 함수 하나(`apps/admin/server/bff.ts`)이고, 운영은 Vercel 함수(`apps/admin/api/bff.ts`, `vercel.json` rewrite로 모든 `/api/*`를 받음. 파일 이름 catch-all `[...path]`는 Next.js가 아니면 한 단계 경로만 받아 쓰지 않음), 로컬은 Vite 개발 서버 플러그인(`apps/admin/server/vitePlugin.ts`)이 같은 함수를 부른다. Vercel CLI 없이 `pnpm --filter @app/admin dev` 하나로 화면과 BFF가 함께 뜬다.
- BFF가 하는 일
  - 로그인: 백엔드가 준 토큰을 httpOnly 쿠키(`bunch_admin_access`, `SameSite=Strict`, https면 `Secure`, 세션 쿠키)로 저장하고 응답 본문에서 지운다.
  - 중계: `/api/v1/admin/*`만 백엔드로 보내고 쿠키의 토큰을 Bearer로 붙인다. 토큰이 없으면 백엔드를 거치지 않고 401. 백엔드가 401이면 쿠키를 지운다.
  - 로그아웃: 백엔드 세션을 끝내고(실패해도) 쿠키를 지운다.
  - 장소 검색(`GET /api/places/search?q=`, #717): 번치 스팟 장소를 카카오 로컬 키워드 검색으로 찾는다. 카카오 키를 브라우저에 두지 않으려고 BFF가 대신 부르고(web 위치 검색과 같은 방식), 쿠키만 흉내 내 호출량을 쓰지 못하게 백엔드 `/api/v1/admin/me`로 토큰을 먼저 확인한다. 검색어는 1~50자.
  - 다른 사이트의 바꾸는 요청을 막는다(`Sec-Fetch-Site`, 없으면 `Origin`).
- 백엔드 주소는 서버 전용 환경 변수 `API_BASE_URL`, 카카오 키는 `KAKAO_REST_API_KEY`다(`VITE_` 아님, 브라우저 번들에 들어가지 않음). 카카오 키가 없으면 장소 검색만 503. 지금은 web과 같은 카카오 키를 써서 하루 호출량을 함께 쓴다(어드민 토큰이 새 검색을 반복하면 web 위치 검색까지 멈출 수 있음). 호출 수 제한은 두지 않고, 나중에 어드민 전용 카카오 앱 키로 나눈다(2026-12-03 사용자 결정, #717 보안 리뷰).
- 화면은 토큰을 다루지 않는다. 어느 요청이든 401이면 QueryClient 공통 처리가 캐시를 비우고 로그인 화면으로 보낸다(1시간 미사용 자동 로그아웃, 기능명세 9.3.1 로직 2). 관리 화면 route는 내 정보(`/api/v1/admin/me`)로 로그인 여부를 확인한다(화면 이동용, 실제 거절은 백엔드).

## 검토한 대안

- **브라우저가 백엔드를 직접 부르고 토큰을 `sessionStorage`에 둠**: 서버가 필요 없지만, 백엔드 CORS 수정이 필요하고 화면에 스크립트 삽입 취약점이 생기면 토큰이 읽힌다. 이전 보안 결정과도 어긋난다.
- **토큰을 메모리에만 둠**: 안전하지만 새로고침·새 탭마다 다시 로그인해야 하고, CORS 문제는 그대로다.
- **백엔드에 httpOnly 쿠키(A) 요청**: 가장 깔끔하지만 백엔드 작업(쿠키 발급·CORS·CSRF)을 기다려야 한다. BFF는 백엔드를 바꾸지 않는다.
- **프레임워크 전환(React Router 프레임워크 모드·Next.js)**: 031의 재검토 조건이다. BFF가 할 일이 쿠키와 중계뿐이라 함수 하나로 충분하고, 이미 만든 화면·URL 검색 조건 검증을 다시 짤 이유가 없다.

## 영향

- 어드민도 web처럼 Vercel에 올리되 프로젝트는 따로 둔다(Root Directory `apps/admin`, `apps/admin/vercel.json`). `/api/*` 밖의 주소는 `index.html`로 돌려 새로고침해도 화면이 열린다. 함수 지역은 `icn1`.
- Vercel 함수는 요청 본문이 약 4.5MB를 넘으면 받지 않는다. 번치 스팟 사진(명세 최대 10MB)을 BFF로 보내면 막히므로 번치 스팟 연동 때 정한다(사진 직접 업로드 주소 요청 또는 한도 조정).
- `apps/admin/server/`와 `apps/admin/api/`는 화면 코드(`src/`)를 import하지 않는다. 화면은 `src/api/http.ts`로 같은 출처의 BFF만 부른다.

## 검증 / 후속 작업

- `apps/admin/server/bff.test.ts`가 쿠키 속성·토큰 제거·경로 허용 목록·CSRF·401 처리를 확인한다. 로컬에서 개발 서버(`dev.bunch.kr`)로 로그인 실패(`ADMIN_001`)와 로그인 화면 이동을 확인했다.
- 운영 배포 workflow·`admin.bunch.kr` 도메인·Vercel 환경 변수 등록 절차는 #721에서 만들었다(`docs/workflows/admin-deployment.md`). 배포 뒤 `/api/*` rewrite(`api/bff.ts`)와 응답 헤더 `x-vercel-id`(`icn1`)를 확인한다.
- #721에서 정리한 것:
  - 로그인 응답의 `Set-Cookie`에 `Secure`가 붙는지는 배포 뒤 확인 항목에 넣었다. 쿠키 속성은 Vercel 함수가 받은 요청 주소의 프로토콜로 정한다.
  - Deployment Protection은 Standard(운영 도메인 밖 배포 주소 보호)로 두고 끄지 않는다. Git 연결이 없어 preview 배포는 없고, 켜게 되면 `API_BASE_URL`을 Production과 Preview로 나누고(preview는 dev 백엔드) fork PR 배포는 끈다. 고친 BFF가 preview에서 관리자 자격 증명을 받을 수 있기 때문이다.
- 운영 배포 뒤 후속(#721 범위 밖):
  - 백엔드 로그인 시도 제한(429)이 IP 기준인지 확인한다. BFF는 클라이언트 IP를 넘기지 않아 모든 요청이 Vercel 출구 IP로 보인다. IP 기준이면 Vercel이 넣는 `x-forwarded-for`를 넘긴다.
  - CSP·HSTS 헤더를 `vercel.json`에 둘지 정한다.

## 재검토 조건

- 백엔드가 어드민 경로에 httpOnly 쿠키·CORS를 지원하면 → BFF를 없애고 직접 호출로 돌아갈지 비교한다.
- BFF가 쿠키·중계 밖의 서버 로직(조합·캐시·파일 처리)을 맡게 되면 → 프레임워크 전환을 다시 비교한다.
