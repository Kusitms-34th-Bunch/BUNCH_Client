# 036: 타입 검사 CLI만 TypeScript 7로 돌린다

- 상태: accepted(2026-12-02 #685 머지)
- 기록일: 2026-12-02
- 구현 상태(2026-12-02 #684): 웹·어드민·공용 패키지와 루트 E2E의 `tsc --noEmit`이 TS 7.0으로 돈다. 에디터·Next 빌드·ESLint·Storybook은 TS 6.0 API를 그대로 쓴다. 모바일 쉘은 바꾸지 않았다.
- 이후 변경(#684): [037](./037-oxlint.md)로 ESLint를 지워 lint는 TS 6 API 대신 oxlint-tsgolint(TS 7 기반)를 쓴다.
- 선행: [035](./035-pnpm-workspace.md)(TS 7은 Yarn PnP에서 import를 찾지 못함)

## 배경

- TypeScript 7.0(2026-07 정식)은 Go로 새로 쓴 컴파일러다. 공식 발표 기준으로 TS 6.0에서 오류 없이 컴파일되던 코드는 7.0에서도 같게 컴파일된다.
- 7.0에는 JS API가 없고 7.1에서 새 API가 나올 예정이다. typescript-eslint(8.64는 TS `<6.1.0`만 지원), Next 빌드의 타입 검사, 에디터의 `tsserver`는 `typescript` 모듈을 직접 불러 6.0이 필요하다.
- 공식 발표는 두 버전을 npm 별칭으로 나란히 두라고 권한다.

## 결정

- `typescript`는 실제 TS 6.0 패키지(`~6.0.3`)로 두고, catalog에 `'@typescript/native': npm:typescript@^7.0.2` 별칭을 더해 타입 검사를 하는 workspace(루트·web·admin·design-system·api-core·bridge)가 함께 받는다.
- 두 패키지 모두 이름이 `typescript`이고 `tsc` 실행 파일을 낸다. pnpm은 같은 이름끼리 충돌하면 높은 버전을 연결하므로 `node_modules/.bin/tsc`는 7.0, `tsserver`와 `require('typescript')`는 6.0이 된다(pnpm 11.24 `compareCommandsInConflict`). 각 workspace의 `typecheck` 스크립트는 그대로 `tsc --noEmit`이다.
- 공식 예시처럼 `typescript`를 `@typescript/typescript6`(실행 파일 `tsc6`)로 바꾸지 않은 이유: 이 호환 패키지에는 `lib/tsserver.js`가 없어 에디터의 `js/ts.tsdk.path`가 깨지고, `typescript`를 peer로 받는 도구(commitlint·perfectionist·storybook 확장 설정)의 버전 범위를 모두 바꿔야 한다.

## 측정(2026-12-02, 같은 Mac, Node 24.18.0, turbo `--force`, tsbuildinfo 삭제·`--incremental false`)

| 항목                               | TS 6.0.3            | TS 7.0.2             |
| ---------------------------------- | ------------------- | -------------------- |
| `pnpm typecheck`(5개 workspace)    | 23초 / 최대 1,217MB | 5.4초 / 최대 1,699MB |
| `apps/web` `tsc --noEmit`(5,183개) | 7.2초 / 1,479MB     | 1.7초 / 1,814MB      |
| 오류 수                            | 0                   | 0                    |

- 최대 메모리는 늘었다. TS 7이 기본으로 검사기 4개를 병렬로 돌리기 때문이다(`--checkers`). 시간은 한 번씩 잰 값이다.
- 일부러 넣은 타입 오류(`const x: number = "a"`)를 TS 7도 같은 코드(TS2322)로 잡는 것을 확인했다.

## 결과와 위험

- 같은 저장소에서 타입 검사(TS 7)와 에디터·빌드 검사(TS 6)가 다른 컴파일러다. PR CI는 next build 안의 검사를 건너뛰므로(`NEXT_SKIP_TYPECHECK`) TS 7만 본다. 배포 빌드(Vercel·`web-deploy.yml`)는 TS 6으로 검사하므로 실제 배포 게이트는 TS 6이다. 공식 호환 주장은 6→7 방향뿐이라, TS 7은 통과하고 TS 6만 실패하는 코드는 CI가 통과해도 배포 빌드에서 처음 깨질 수 있다. 차이를 발견하면 재현 코드와 함께 기록한다.
- `tsc`가 7.0을 가리키는 것은 pnpm의 실행 파일 충돌 규칙에 기대고 있다. `pnpm exec tsc -v`로 확인할 수 있고, 규칙이 바뀌어 6.0이 연결돼도 결과는 같고 느려질 뿐이다.
- `next build`의 타입 검사는 계속 TS 6 API로 돈다(웹 빌드 중 약 10초).

## 다시 검토할 조건

- TS 7.1의 API가 나오고 typescript-eslint·Next·Storybook이 지원하면 `typescript`를 7로 올리고 별칭을 지운다.
- 두 컴파일러의 결과가 달라 CI와 에디터가 엇갈리거나, 배포 빌드에서만 타입 오류가 나면 TS 6으로 되돌린다.
