# Architecture Rules

## web

- `src/app`은 Next.js route, layout, metadata와 provider 조립을 담당한다.
- 화면·feature 로직은 `src/features`, 재사용 가능한 인프라는 `src/shared`에 둔다. 디자인 시스템 UI 컴포넌트를 조합해 domain 문구·route·데이터·행동을 붙이는 것은 `src/features`가 맡는다.
- `shared`는 특정 domain이나 route를 import하지 않는다(`apps/web/lint/import-boundaries.mjs`가 `@/features/*`·`@/app/*` import를 막음).
- `src/mocks`는 가짜 백엔드(MSW handler, 가짜 DB, 켜는 게이트)만 둔다. 화면 코드(`features`)는 import하지 않는다. 운영 코드는 `app/layout.tsx`의 `ApiMockingGate`만 쓰고, 테스트는 `vitest.setup.ts`와 각 테스트 파일이 `mocks/server`·`mocks/db`를 import한다(가짜 DB를 쓰면 server import 필수, `pnpm lint`의 `check:mock-imports`). handler는 UI feature가 아니라 백엔드 resource 단위로 나눈다(`handlers/members.ts`).
- `shared/config`에는 특정 영역에 속하지 않는 환경 변수와 라이브러리 초기화·옵션 객체(예: Sentry), `shared/lib`에는 feature `lib/`와 같이 순수 함수와 라이브러리 연결 래퍼를 둔다. 앱 전체가 기대는 인프라이거나 파일이 여러 개로 늘어날 설정은 영역 폴더(`api/`, `query/`, `bridge/`)로 두고, 그 영역의 환경 변수도 영역 폴더에서 읽는다. 앱 공용 provider는 `shared/providers/`에 두고 조립은 layout이 맡는다.
- `shared`는 역할별 폴더만 둔다. 도메인 폴더(예: `shared/lib/invitation/`)는 만들지 않는다. `features`의 도메인 경계를 `shared` 안에 다시 만들면 둘 곳을 정하는 기준이 둘로 갈라진다.
  - 역할 폴더가 커지면 같은 역할 안에서 주제별 하위 폴더로 묶는다(예: `lib/image/`, `lib/navigation/`, `hooks/overlay/`, `hooks/scroll/`).
  - 기준은 같은 주제의 구현 파일이 3개 이상일 때다(테스트 제외). 2개 이하인 주제와 어느 주제에도 맞지 않는 범용 파일은 역할 폴더 바로 아래에 둔다(2026-11-24 사용자 결정).
  - `shared/api`는 서버 전용 파일을 `shared/api/server/`로 나눴다(2026-11-16, 서버 전용 10개). 나눈 기준은 파일 수보다 실행 위치다. 쿠키·토큰을 다루는 서버 코드와 브라우저 요청 코드가 한 폴더에 섞이면 import해도 되는지가 이름으로 구분되지 않는다.
  - `shared/lib`·`shared/hooks`는 주제별 하위 폴더로 나눴다(2026-11-23). `lib`는 `image/`·`navigation/`·`native/`·`photos/`(사진함·번들이 함께 쓰는 사진 타입·날짜·선택 계산, 2026-11-30 #617)·`profile/`, `hooks`는 `native/`·`overlay/`·`profile/`·`scroll/`다.
  - 예: 로티(`lottieLight`·`lottieLoader`)는 2개라 `lib/` 바로 아래에 있다.
  - `shared/api`는 요청 기반 파일(`bffApi`·`browserClient`·`errorStatus`·`idempotencyKey`·`ids`·`stableSignedUrls`)을 `shared/api/client/`로 나눴다(2026-11-24). 여러 feature가 쓰는 요청 함수는 `shared/api/` 바로 아래에 둔다. 번치·내 계정처럼 도메인으로 나누지 않는다(위 도메인 폴더 금지).
- feature 폴더는 역할별로 나눈다(예: `components` UI, `constants` 상수, `hooks` 일반 hook, `contexts` context·provider, `lib`·`utils` 순수 함수, `fixtures` API 연결 전 샘플 데이터·테스트 공용 값). 필요한 폴더만 만들고(빈 폴더는 두지 않음, `docs/architecture/data-layer.md`), 정해진 목록은 없다. `features/auth`가 역할 폴더 스캐폴딩의 예이고, API 연동 파일(`api/`, `queries/`, 필요할 때 `model/`)은 `docs/architecture/data-layer.md`의 "파일 배치 (web)"를 따른다.
- 폴더 이름은 같은 종류를 여러 개 모으면 복수(`components/`, `hooks/`, `providers/`, feature의 `queries/`), 영역·인프라를 부르면 단수(`api/`, `query/`, `config/`, `lib/`)로 짓는다.
- `components/`에는 UI 컴포넌트와 해당 컴포넌트의 테스트·spec·스타일만 둔다. 공개 컴포넌트 export용 `index.ts`는 예외다. 화면 전용이어도 별도 파일로 분리한 hook은 `hooks/`, 순수 함수는 `lib/`·`utils/`, 라이브러리 연결 래퍼는 `lib/`에 둔다. 상수·타입도 별도 파일이면 각 역할 폴더로 분리한다. 컴포넌트 파일 안의 작은 handler·상수까지 억지로 추출하지 않는다.
- 역할 폴더가 커지면 같은 역할 안에서 화면(흐름)별 하위 폴더로 묶는다(예: `components/join`, `hooks/join`, `lib/join`). 화면 흐름이 같아도 역할이 다른 파일을 `components/join`에 함께 넣지 않는다. 흐름 이름은 route에서 feature 기본 경로(그 feature 화면이 공통으로 시작하는 경로, 예: bunch-home·bundle은 `/bunch`, photo-box는 `/photos`) 다음 첫 조각으로 정한다. 기본 경로 자체는 `home`, 기본 경로 바로 다음 조각이 동적이면 `detail`, 기본 경로 밖의 route는 그 첫 조각이다(예: `/bunch/menu/leave` → `components/menu`, `/bunch/drafts/[draftId]` → `components/drafts`, `/photos/[photoId]` → `components/detail`, `/bunches/[bunchId]` → `components/bunches`). 부품은 그것을 쓰는 화면의 폴더를 따라간다. 여러 흐름이 쓰거나 다른 feature가 import하는 파일, 그런 공용 파일만 쓰는 부품은 해당 역할 폴더 바로 아래에 둔다. 테스트는 대상 구현 파일 옆에 두고, 컴포넌트 spec은 `docs/workflows/spec-writing.md`를 따른다.
- 웹 앱에서 import하는 이미지·로티 등 정적 자산은 `src/shared/assets/`에서 종류별로 관리한다(예: `lotties/`). URL로 직접 제공하는 파일은 `public/`에 둔다. 재생 컴포넌트·hook·도메인 로직은 자산과 함께 옮기지 않고 해당 feature에 둔다.
- 다른 feature의 내부 파일은 import하지 않는다(lint로 검사, 기준과 예외는 `docs/architecture/domain-ownership.md`). 둘 이상의 feature가 쓰게 되면 `shared`로 옮기거나 route에서 조합한다.
- 둘 이상의 feature가 같은 뜻으로 쓰는 경로·문구는 `shared/constants/`(`paths.ts`의 `APP_PATHS`, `messages.ts`의 `COMMON_MESSAGES`)에 둔다. 각 feature 상수는 자기 이름(상황별 key)을 유지하고 값만 가져온다. 한 feature만 쓰는 값은 그 feature에 둔다. 예외로 서비스 전체에 걸린 주소·스토어 정보(운영·앱 열기 도메인, App Store ID, 서비스 이름·슬로건)는 쓰는 곳이 하나여도 `shared/constants/site.ts`에 모은다. 도메인·스토어가 바뀔 때 한 곳에서 고치기 위해서다.
- `shared/lib`·`shared/hooks`·`shared/api`는 관심사별 하위 폴더에 둔다. 나누는 기준은 위 「역할 폴더가 커지면」을 따른다.
  - `profile`: 이름·닉네임·성별·출생연도 입력과 프로필 사진 자르기
  - `image`: 사진 읽기·자르기·주소 검사
  - `navigation`: 화면 이동·기록·전환 키·이동 뒤 안내
  - `native`: 앱 쉘 기능(클립보드·진동·푸시·사진 선택·네이티브 버튼과 토스트)
  - `scroll`·`overlay`(hooks만): 스크롤 위치·헤더 숨김, 창 열림·초점 복원
- `features/<feature>/components/index.ts`는 route가 쓰는 화면 컴포넌트만 내보내는 생성 배럴이다. `pnpm gen:feature-index`(`turbo/workflows/gen-feature-barrels.mjs`)가 `src/app`이 `@/features/<feature>/components`에서 import하는 이름을 읽어 만들고, `check:generated`가 최신 여부를 검사한다. 직접 고치지 않는다. route(`src/app`)는 이 배럴로 import하고, feature 내부 파일은 배럴을 거치지 않고 상대 경로로 직접 import한다(순환 import 방지). 예외: layout은 배럴 대신 컴포넌트 파일을 직접 import한다. layout은 그 아래 여러 화면이 함께 받기 때문이다(`(app)/layout.tsx`, `(app)/(main)/layout.tsx`, 번들 만들기·작성 중 번들, 번치 만들기 단계). 서버 컴포넌트가 배럴에서 하나만 가져와도 Next가 그 배럴의 클라이언트 컴포넌트를 모두 그 화면의 클라이언트 참조로 올려, 로그인 화면에도 번치 홈 화면들이 실렸다(#534, 로그인 화면이 처음 받는 JS 621KB → 488KB, `sideEffects`로는 걸러지지 않음). 생성기는 배럴로 import하는 이름만 모으므로 layout이 직접 가져가는 이름은 배럴에서 빠진다. 내부 부품은 route가 import하지 않으므로 공개되지 않는다. 새 화면을 route에서 쓰기 시작하면 `pnpm gen:feature-index`를 실행한다. 화면이 많아져 로드가 느려지면 흐름별 배럴로 나눈다.
- 해당 domain 안에서만 쓰면 `features`에 두고, 두 곳 이상에서 쓰게 되면 `shared`로 올린다.
- 서버 전용 코드는 browser client 경로에 섞지 않는다.
- 화면 틀은 `src/shared/components/layout`의 `AppFrame`(공통 폭·중앙 정렬·화면 높이·Safe Area)과 `PageShell`(`header`·`children`·선택적 `bottom` slot 배치와 본문 스크롤)이 맡는다. `AppFrame`은 일반 화면의 route group `(app)/layout.tsx`에서 한 번만 쓰고(루트 layout은 문서·viewport 같은 전역 경계만 맡는다, `(app)` layout 밖에서 그려지는 루트 404는 예외로 직접 쓴다), 화면은 `PageShell`을 한 번만 써서 영역을 채운다. `<main>` landmark는 `PageShell`만 만들므로 중첩하지 않는다. `header`·`bottom` 슬롯에는 화면이 `<header>`, `<nav aria-label>` 같은 요소를 직접 넣는다(셸은 래퍼를 div로만 둬서 landmark가 중복되지 않는다). 헤더 종류·버튼 동작·본문 좌우 패딩은(사진이 가장자리까지 펼쳐지는 화면이 있어 셸이 강제하지 않음) 화면이 정하고, 번들 룸처럼 별도 스크롤·캔버스가 필요한 화면은 `(app)` group 밖에 두어 폭·Safe Area 틀을 받지 않게 한다(그 화면이 직접 `<main>`을 둔다). 하단 내비게이션이 있는 탭 화면은 route group `(app)/(main)`에 두고, 그 layout이 각 page의 `PageShell` 아래에 탭 막대(`features/main-navigation`의 `MainTabBar`)를 붙이되, 막대는 음수 margin으로 본문 위에 겹쳐 떠 있고 아래에 16px 여백을 두며 그 아래가 Safe Area다(Figma 사진함_02: 막대 64px, 막대 위 11px부터 Safe Area까지 투명 → 검정 4% → 검정 10% 그라데이션). 막대가 보이는 동안 layout(`app/(app)/(main)/layout.tsx`)이 CSS 변수 `--main-tab-bar-height`(5rem + 아래 Safe Area, 막대 64px + 아래 여백 16px)와 `--main-tab-bar-scroll-inset`(7.25rem + 아래 Safe Area, 위 값 + 스크롤 끝 사진과 막대 사이 36px)을 내려 준다. iOS 쉘처럼 시스템 탭 바가 그리면 `--main-tab-bar-height`는 아래 Safe Area만, `--main-tab-bar-scroll-inset`은 아래 Safe Area + 2.25rem이다. 고정 요소와 아래(막대 또는 화면 끝) 사이 간격은 세 번째 변수 `--main-tab-bar-float-gap`(10px)이 맡고, 막대를 숨겨도 유지한다(선택 모드의 「⋯」도 화면 끝에서 10px 위). `PageShell` 본문이 `--main-tab-bar-scroll-inset`만큼 아래 여백과 `scroll-pb`를 스스로 두므로 화면은 신경 쓰지 않아도 되고, 「+」 같은 고정 요소만 `--main-tab-bar-height + --main-tab-bar-float-gap`만큼 올린다. 선택 모드처럼 탭 이동을 막는 화면은 `shared/components/layout`의 `HideMainTabBar`를 렌더하는 동안만 막대를 숨기고(layout이 `:has()`로 감지) `--main-tab-bar-height`와 `--main-tab-bar-scroll-inset`도 아래 Safe Area만으로 되돌린다. layout은 `PageShell`을 쓰지 않으므로 page는 지금처럼 `PageShell`을 한 번 써서 헤더를 화면마다 정한다. iOS 쉘에서는 탭 막대를 시스템 탭 바가 그리고 웹 막대는 숨긴다(`docs/architecture/mobile-shell.md`).
- route 폴더에는 metadata, loading·error 경계, 얇은 조립만 둔다. route 안에서만 쓰이는 UI·hook·utility는 해당 route의 private 폴더에 가깝게 둔다.
- 다른 route에서도 같은 사용자 행동과 계약으로 재사용될 때만 domain feature로 올린다. 파일 수나 이름의 유사성만으로 공통화하지 않는다.
- dynamic segment, search parameter, redirect는 route 경계에서 해석·검증한다. 검증되지 않은 URL 입력을 domain 전체에 전파하지 않는다.
- lazy loading은 초기 bundle 또는 상호작용 지연이 측정된 경우에만 사용하고 loading fallback과 오류 경계를 함께 제공한다.

## admin

- `src/routes`는 TanStack Router 파일 기반 route 정의와 route-level 설정만 담당한다.
- `src/pages`는 화면을 조립하고, 사용자 행동 단위 로직은 `src/features`에 둔다.
- 공용 UI는 `src/components`, API 호출은 `src/api`, 재사용 유틸리티는 `src/lib`에 둔다.
- 여러 화면이 쓰는 공용 hook은 `src/hooks/` 바로 아래에 두고 `common` 같은 하위 단계를 만들지 않는다. 도메인에 붙은 hook은 그 feature의 `hooks/`에 둔다(2026-12-03 #706 사용자 결정).
- BFF(인증 쿠키·어드민 API 중계)는 `server/`(Web 표준 `Request → Response`, `bff.ts`)에 두고, 운영은 Vercel 함수 `api/[...path].ts`, 로컬은 Vite 개발 서버 플러그인(`server/vitePlugin.ts`)이 같은 함수를 부른다(`docs/decisions/records/039-admin-bff-on-vercel.md`). `server/`·`api/`는 `src/`를 import하지 않고, 화면은 `src/api/http.ts`로 같은 출처의 `/api/`만 부른다. 백엔드 주소는 서버 전용 `API_BASE_URL`, 장소 검색용 카카오 키는 서버 전용 `KAKAO_REST_API_KEY`다(카카오 호출은 `server/placeSearch.ts`).
- 접근 제어는 router context의 `queryClient`로 한다. `_admin` route의 `beforeLoad`가 내 정보(`meQueryOptions`)를 확인해 로그인하지 않았으면 `/login`으로 보내고, 어느 요청이든 401이면 QueryClient 공통 처리(`src/router.tsx`의 `onUnauthorized`)가 캐시를 비우고 `/login`으로 보낸다.
- route 화면 코드는 자동 분할(`autoCodeSplitting`)이라 처음 들어갈 때 받는다. 받는 동안 이전 화면을 붙잡지 않도록 router의 `defaultPendingComponent`(`RoutePending`)가 본문을 받는 중 자리로 바꾸고(사이드바 틀 안에서만 그리며, 틀이 아직 없는 처음 접속 때는 그리지 않는다), 로그인 화면은 첫 화면 코드를, 관리 화면은 사이드바 메뉴 화면과 navigate로 들어가는 스팟 등록·수정 화면 코드를 `loadRouteChunk`로 미리 받는다. route 전체 미리 불러오기(`preloadRoute`)는 `beforeLoad`의 내 정보 확인까지 돌리므로 코드만 받는다. 로그인 여부를 확인하는 `_admin`·`/login`은 `pendingMs: Infinity`로 받는 중 자리를 띄우지 않는다(사이드바 없는 본문 자리가 먼저 뜨지 않게). 새 메뉴 화면이나 링크 없이 들어가는 화면을 추가하면 `_admin.tsx`의 `PRELOAD_ROUTE_IDS`에도 넣는다.
- 서버 상태는 도메인 단위로 `src/api/<도메인>/` 폴더에 두고 feature에 두지 않는다(`docs/decisions/records/034-admin-queries-by-resource.md`, 2026-12-02 #676). 어드민은 여러 화면이 같은 서버 데이터(신고, 정지 대상)를 나란히 보는 구조라, 한 화면의 mutation이 다른 화면의 캐시도 갱신해야 하기 때문이다. 지금 도메인은 `reports`(신고), `suspensions`(정지 대상 회원·번치), `auth`(로그인), `spots`(번치 스팟), `places`(장소 검색, 번들 위치와 같은 서비스)다. 도메인 폴더의 파일은 아래 다섯 종류로 나누고, 다른 이름의 파일도 화면·디자인 시스템은 import하지 않는다(oxlint 기본 검사).
  - `api.ts`: 요청 함수. React·TanStack Query와 무관하게 둔다. 가짜 서버는 `src/api/`에 두지 않는다. 화면 테스트가 가짜 서버에 기대면 `src/test/fakes/<도메인>.ts`에 두고 테스트에서 `vi.mock('@/api/<도메인>/api', () => import('@/test/fakes/<도메인>'))`로 끼운다(같은 함수 모양, #710 신고부터). 응답 변환은 도메인 `api.test.ts`가 `requestData`만 흉내 내고 스키마 검사는 실제로 거쳐 확인한다.
  - `types.ts`: 화면이 쓰는 요청·결과 타입과 업무 오류. 실제 API를 붙인 도메인은 응답을 zod 스키마로 검사하고 `satisfies z.ZodType<ApiContract<생성 타입>>`으로 Swagger 계약과 묶은 뒤 화면 타입으로 바꾼다. 스키마가 많은 도메인은 `schemas.ts`(응답 스키마)·`mappers.ts`(서버 값 → 화면 타입)로 나누고 `api.ts`만 이 둘을 import한다(#710 reports, 작으면 `api.ts` 한 파일)(`docs/architecture/data-layer.md`, `src/api/http.ts`의 `requestData`, 2026-12-03 #706 auth·#710 reports). 여러 도메인이 함께 쓰는 서버 값 변환(신고 사유·처리 상태·대상 유형·정지 기간의 대문자 enum ↔ 화면 값)은 `src/api/serverValues.ts`에 둔다. 가짜 요청만 있는 도메인의 타입은 연동할 때 생성 타입에 맞춘다. 여러 도메인이 함께 쓰는 값(신고 사유·처리 상태, 정지 정보 등)은 `src/api/types.ts`, 테스트 가짜 서버 공통 부품(지연·페이지 자르기·정지 종료일)은 `src/test/fake.ts`에 둔다(#661, 모든 도메인을 연동한 뒤 #719에서 `src/test`로 옮김).
  - `keys.ts`: 그 도메인의 query key. 다른 도메인 캐시를 갱신할 때는 그 도메인의 `keys.ts`를 가져다 쓴다(예: 신고 처리 → 정지 대상, 정지 해제 → 신고 상세).
  - `queries.ts`: `queryOptions`·mutation hook·무효화 범위. 서버 상태만 다루고 토스트를 직접 띄우지 않는다. 실패 안내 문구는 조회(`queryOptions`)와 mutation의 `meta.errorMessage`(mutation은 오류마다 다르면 함수)로 적고, `src/providers/queryClient.ts`의 공통 처리가 띄운다(조회는 2026-12-03 #706부터, 화면의 `useEffect` 토스트를 없앰). 조회는 최종 실패한 요청마다 알리고, 같은 공통 문구가 떠 있는 동안은 `Toaster`의 `ignoreRepeatsOf`가 겹쳐 띄우지 않는다(web과 같음). 검색 확인(`use…SearchCheck`)의 `fetchQuery`는 누른 결과를 기다리는 동작이라 재시도하지 않는다. 문구 상수는 `src/lib/messages.ts`에 둔다. `meta.errorMessage`가 없으면 공통 안내도 없으므로, 화면이 실패를 직접 보여 주는 mutation과 실패해도 알리지 않는 조회(배지 건수 등)만 뺀다. 조회 재시도는 web과 같은 `createRetryPolicy`(끊긴 연결·시간 초과·5xx만, 4xx는 재시도 없음)를 QueryClient 기본값으로 쓴다. 결과에 따른 화면 처리(로그인의 입력란 오류 등)는 실패가 아니라 성공 응답에서 화면이 정한다. 요청 중 다른 메뉴로 가도 안내가 사라지지 않게 하려는 것이다. 실패 뒤 화면 상태(확인창 닫기 등)만 화면이 `mutate`의 `onError`에서 정한다.
  - `src/features/<feature>/`: 화면 로직(컴포넌트, search 검증, 화면 문구·색·상수는 `model.ts`). 화면은 `queryClient`를 직접 다루지 않고 `queries.ts`의 options·hook과 `types.ts`만 쓴다.
  - 의존은 `routes·pages·features·components·hooks → queries·keys → api·types` 한 방향이다. `schemas`·`mappers`는 `api` 아래에 있고 `api`만 가져다 쓴다(`mappers`는 `schemas`의 타입만). `src/api/serverValues.ts`는 도메인 `api`·`schemas`·`mappers`만 쓴다. `api`·`types`는 React Query·`queries`·`keys`·화면을, `queries`·`keys`는 화면과 디자인 시스템을 import하지 않고, 화면은 `api`를 직접 import하지 않는다. 운영 코드 전체(`src/test` 밖)는 테스트 코드(`src/test`)를 import하지 않는다(oxlint `no-restricted-imports`로 검사, 테스트 파일과 `src/test` 안은 제외, #723). feature끼리는 import하지 않고 route 주소로 잇는다. api·queries·feature가 함께 쓰는 순수 함수는 `src/lib`에 둔다(2026-12-01 #649 리뷰).
- 관리 화면 틀(사이드바 + 본문)은 `src/components/layout`의 `AdminLayout`이 맡고, 경로 없는 layout route `src/routes/_admin.tsx`에서 한 번만 쓴다. `_admin` 아래 화면은 `<main>`을 만들지 않고 틀이 만든다. `/login`처럼 사이드바가 없는 화면은 `_admin` 밖에 두고 자기 `<main>`을 둔다(2026-12-01 #646).
- 새로운 공통화는 실제 두 곳 이상에서 필요해진 뒤에 한다.
- route 파일에는 path, search validation, loader·prefetch, access control과 page 연결만 둔다. 화면 조립은 `pages`, 사용자 행동 단위는 `features`가 소유한다.
- 한 page 안에서만 쓰이는 section, hook, utility는 page 가까이에 두고, 여러 page에서 같은 계약으로 재사용될 때 feature 또는 app 공용으로 승격한다.
- route parameter와 search input은 type만 믿지 않고 route 경계에서 검증한다. loader가 준비한 서버 상태와 component query의 책임을 중복하지 않는다.

## shared packages

- 디자인 시스템은 framework-agnostic React UI, token, utility만 공개한다.
- 앱 전용 layout, business rule, API hook은 디자인 시스템으로 올리지 않는다.
- 외부 consumer는 package public export를 사용한다. package 내부 구현은 가까운 파일 경로를 사용한다.
