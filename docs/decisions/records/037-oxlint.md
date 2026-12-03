# 037: lint를 ESLint에서 oxlint로 옮긴다

- 상태: accepted(2026-12-02 #685 머지)
- 기록일: 2026-12-02
- 구현 상태(2026-12-02 #684): 루트·web·admin·design-system·api-core·bridge의 lint를 oxlint 1.94(타입 기반 규칙은 oxlint-tsgolint 7.0)로 바꾸고 ESLint 설정을 지웠다. 모바일 쉘은 Expo lint 대상이라 바꾸지 않았다.
- 선행: [035](./035-pnpm-workspace.md)(pnpm), [036](./036-typescript-7-typecheck.md)(TS 7, tsgolint가 같은 컴파일러를 씀)

## 배경

- ESLint는 typescript-eslint 타입 기반 규칙 때문에 workspace마다 TypeScript 프로그램을 다시 만들었다. web 하나가 캐시 없이 52초, 최대 메모리 2.6GB였다(2026-12-02 로컬).
- typescript-eslint 8.64는 TS `<6.1.0`만 지원해, TS 7로 옮겨도 lint는 TS 6에 묶여 있었다(036).

## 결정

- 규칙은 `@oxlint/migrate`로 기존 ESLint 설정(base·react·next)을 옮겨 `packages/lint-config/oxlint/{base,react,next,untyped-js}.json` 프리셋으로 두고, 각 workspace의 `.oxlintrc.json`이 extends한다. 버전은 정확히 고정한다(`oxlint` 1.94.0, `oxlint-tsgolint` 7.0.2007).
- `env`는 extends로 이어지지 않아 각 `.oxlintrc.json`에 둔다. JS 파일은 ESLint recommended처럼 `no-undef`를 켜고, 타입 기반 규칙은 workspace에서는 tsconfig 밖 JS(설정·`scripts`·`lint`)에서만, 루트에서는 모든 JS에서 끈다(`untyped-js.json`). 남은 disable 주석은 경고한다(루트 설정의 `reportUnusedDisableDirectives`, workspace는 이 옵션을 루트에서만 받아 lint 스크립트의 `--report-unused-disable-directives`).
- oxlint가 직접 지원하지 않는 것은 아래처럼 옮긴다.

| ESLint                                                                                        | oxlint                                                                                                                                       |
| --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `unused-imports/*`                                                                            | 내장 `no-unused-vars`(같은 옵션, import 포함)                                                                                                |
| `react-compiler/react-compiler`                                                               | 내장 React Compiler 규칙(`react/immutability`·`purity`·`refs` 등, react-hooks 7 권장 중 `component-hook-factories`·`config`·`gating`은 없음) |
| `perfectionist/sort-imports`                                                                  | oxfmt `sortImports`(같은 그룹 순서, 린트 대상 파일에서 결과 차이 0개 확인)                                                                   |
| TanStack Query 플러그인 6개, 자체 `bunch/comment-noun-ending`                                 | JS 플러그인(`jsPlugins`)으로 그대로 실행                                                                                                     |
| web import 경계(look-ahead 정규식·`ignores`·두 규칙 이름에 나눈 블록, `no-restricted-syntax`) | JS 플러그인 규칙 `web/import-boundaries`(`apps/web/lint/import-boundaries.mjs`, 단위 테스트 포함)                                            |
| admin·design-system import 경계                                                               | 내장 `no-restricted-imports`. 테스트 제외는 뒤 override로 대신                                                                               |

- 자체 규칙으로 대체(`packages/lint-config/rules/`, `RuleTester` 단위 테스트):
  - `@tanstack/query/no-void-query-fn` → `bunch/query-fn-returns`. 타입 정보 없이 문법으로 판정한다. `queryFn`의 함수 리터럴(조건식 `id ? fn : skipToken`의 양쪽, `as`로 감싼 것 포함)에서 값을 돌려주는 `return`이 없거나 `undefined`·`void`만 돌려주면 잡는다. 함수 참조·호출 결과로 넘긴 `queryFn`과 `() => logOnly()`처럼 호출 결과가 void인 화살표 함수는 놓친다.
  - `@next/next/no-location-assign-relative-destination` → `bunch/no-location-assign-relative`. 원 규칙은 전역 변수를 scope 목록에서 찾는데 oxlint는 env 전역을 넣지 않아 그대로 실으면 동작하지 않는다. 판정 기준(`location.assign`·`location.href =`, 상대 주소, 지역 선언 제외, `let`·`var`는 읽기 직전 마지막 대입값 추적)은 같고, 상수 식 접기(`getStringIfConstant`)는 문자열·템플릿·`+` 왼쪽만 본다. 수준은 원 규칙(`warn`)보다 엄격한 `error`다.
- oxlint `import/no-duplicates`는 `import type` 선언을 따로 세어, 같은 모듈에 `import type` 선언과 값 import 선언이 함께 있는 경우를 잡지 않는다. 자체 규칙 `bunch/no-split-type-import`가 보완한다(type 선언끼리 중복은 `import/no-duplicates` 담당, TS 문법이라 oxlint로 판정하는 테스트). web 경계 규칙은 `export *`도 네임스페이스 import처럼 판정한다.
- 바뀐 판정: web 경계 규칙은 ESLint 블록 덮어쓰기 대신 합집합이라, feature `api/` 파일도 admin 구역·query 정의 검사를 받는다(`useMutation` import 한 줄이 두 건으로 보고될 수 있음).
- `eslint`는 `packages/lint-config`의 개발 의존성으로만 남는다(자체 규칙 단위 테스트의 `RuleTester`, TanStack 플러그인의 peer).

## 검증(2026-12-02, 같은 Mac, Node 24.18.0)

- 일부러 어긴 파일을 web·admin·design-system에 넣어 두 도구가 잡는 줄을 비교했다. web 24줄 중 22줄, admin 12줄, design-system 4줄이 같았고, 다른 2줄은 위 정렬(oxfmt로 옮김)과 `import/no-duplicates` 차이다.
- 기존 코드에서 oxlint만 새로 잡은 8건을 하나씩 봤다. 테스트의 `?.` 뒤 단언 2건은 코드를 고쳤고, 나머지 6건(필요한 타입 단언을 불필요로 본 tsgolint, 자기 자신을 다시 부르는 콜백, 렌더 중 상태 맞춤 안의 `new Date()`, 네이티브 checkbox의 `role="switch"`, context 파일의 hook export, App Router에 해당 없는 pages 링크 규칙)은 이유를 단 disable 주석이나 web 설정으로 처리했다.
- 시간(캐시 없음, 한 번씩): web ESLint 52초·2.6GB → oxlint 약 4초. 저장소 전체 `pnpm lint --force`(검사 스크립트 포함) 14.8초·1.8GB.

## 결과와 위험

- JS 플러그인(`jsPlugins`)은 oxlint에서 아직 알파다. 실행 방식이 바뀌면 TanStack·자체·web 경계 규칙이 조용히 빠질 수 있어, oxlint를 올릴 때 web 경계 규칙 단위 테스트와 위반 파일 비교를 다시 한다.
- 에디터는 ESLint 확장 대신 oxc 확장(이미 oxfmt에 쓰던 것)이 진단을 띄운다.
- CI의 ESLint 캐시 단계를 지웠다. oxlint는 캐시 없이 전체를 검사한다.

## 다시 검토할 조건

- oxlint JS 플러그인이 타입 정보를 제공하면 `bunch/query-fn-returns`를 원 TanStack 규칙으로 되돌린다.
- JS 플러그인이 정식이 되거나 크게 바뀌면 이 기록과 프리셋을 함께 고친다.
