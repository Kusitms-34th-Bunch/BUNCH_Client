# 035: 저장소 전체를 pnpm workspace로 통일

- 상태: accepted(2026-12-02 #685 머지)
- 기록일: 2026-12-02
- 구현 상태(2026-12-02 #684): 웹·어드민·공용 패키지를 Yarn 4 PnP에서 pnpm 11 workspace로 옮겼다. 모바일 쉘은 같은 pnpm이지만 자체 workspace로 둔다. #685 머지 커밋에서 `Frontend CI`·E2E는 통과했다. Vercel 미리보기 배포는 확인하지 못했고, 루트 Dependabot 의존성 업데이트가 머지 직후 실패했다(원인 미확인, 쉘 workspace는 성공).
- 대체: 002(Yarn PnP workspace 설치 방식 유지), 003(apps/mobile-shell은 Yarn PnP 예외로 pnpm을 쓴다)
- 이후 변경(#684): [038](./038-turbopack.md)로 `--webpack`을 지우고 Turbopack으로 옮겼다.

## 배경

002는 선언하지 않은 의존성을 우연히 쓰지 못하게 Yarn PnP를 택하고, 재검토 조건으로 "새로 도입할 필수 도구가 PnP를 지원하지 않아 유지 비용이 명확히 커질 때"를 두었다. 그 조건이 생겼다.

- TypeScript 7(Go로 새로 쓴 컴파일러, 2026-07 정식)은 Yarn이 TypeScript에 씌우던 PnP 패치를 쓸 수 없어 PnP 저장소에서 import를 찾지 못한다(typescript-go #460·#1652). 타입 기반 lint를 TS 7 위에서 돌리는 oxlint(tsgolint)도 같은 제약을 받는다.
- 모바일 쉘은 Expo/Metro가 PnP를 지원하지 않아 처음부터 pnpm이었다(003). 저장소가 패키지 매니저 둘을 운영했다.
- 에디터는 `.yarn/sdks`와 ZipFS 경로를 거쳐야 했고, 포맷터는 `.vscode/oxfmt.sh` 래퍼가 필요했다(021).
- Vercel 배포 빌드는 Next.js 빌더가 `node_modules/next`를 찾아 그 job만 `node-modules` linker로 따로 설치했다.

## 결정

- 루트 `package.json`의 `packageManager`를 `pnpm@11.24.0`(쉘과 같은 버전)으로 두고, workspace·`catalog`·`packageExtensions`·`patchedDependencies`·`allowBuilds`는 `pnpm-workspace.yaml`에 둔다. Yarn lock의 버전은 `pnpm import`로 그대로 옮겼다.
- 설치 때 스크립트를 돌리는 패키지는 `allowBuilds`에 `true`로 적은 것만 허용한다(지금은 `esbuild`, 쉘은 `@sentry/cli`). 변조 가드(`check-suspicious`)가 허용 목록 밖의 `true`, `pnpmfile`·`configDependencies`·`overrides` 같은 최상위 키, `.pnpmfile.cjs`·`.npmrc`를 막는다.
- Yarn `constraints`(catalog 강제)는 `turbo/workflows/check-catalog.mjs`가 대신한다.
- 모바일 쉘은 루트 `packages`에서 제외한 자체 pnpm workspace로 둔다. `packages/bridge`는 지금처럼 `file:`로 참조한다. 합치지 않는 이유는 셋이다.
  - 쉘의 react·react-native 버전은 Expo SDK가 정하고 `expo install`로만 바꾼다. 한 lockfile에 두면 루트 catalog의 react 범위와 함께 움직일 수 있다.
  - 한 workspace에서 react-native가 두 벌 설치되는 문제(`docs/architecture/mobile-shell.md`)가 다시 생길 수 있다.
  - 쉘 의존성만 바꿔도 루트 lockfile이 바뀌어 web 캐시 키·E2E 선택·테스트 전체 재실행 조건이 함께 깨진다.
- 에이전트 가드는 pnpm만 허용하고 `npm`·`npx`·`yarn` 명령을 막는다.

## 측정(2026-12-02, 같은 Mac, Node 24.18.0, turbo 캐시 끔, 한 번씩)

| 항목                                   | Yarn 4 PnP          | pnpm 11         | 메모                                                                      |
| -------------------------------------- | ------------------- | --------------- | ------------------------------------------------------------------------- |
| 설치(캐시·store 있음, lockfile 그대로) | 1초                 | 0초             |                                                                           |
| 설치(설치물 지운 뒤)                   | 4초                 | 17초            | Yarn은 전역 미러, pnpm은 store에서 다시 링크. Yarn 쪽은 Node 26으로 잰 값 |
| typecheck                              | 15초 / 최대 1,464MB | 23초 / 1,217MB  |                                                                           |
| lint                                   | 87초 / 3,408MB      | 29초 / 1,229MB  |                                                                           |
| test                                   | 201초 / 5,871MB     | 128초 / 2,488MB | Yarn 쪽은 다른 폴더 테스트와 겹쳐 시간이 부풀었을 수 있음                 |
| 웹 빌드                                | 33초 / 2,452MB      | 45초 / 2,295MB  |                                                                           |
| 전체 빌드                              | 35초 / 2,703MB      | 40초 / 2,147MB  |                                                                           |

- 최대 메모리는 모든 항목에서 줄었고, lint·test 시간이 크게 줄었다. 빌드·typecheck 시간은 한 번씩 잰 값이라 차이가 측정 흔들림 안일 수 있다. CI 시간은 PR 실행으로 따로 비교한다.
- pnpm 측정 중 `BundleDetail.test.tsx`의 다시 시도 테스트 하나가 시간 초과로 실패했다. 단독으로 네 번 돌리면 통과하고, 전환 전에도 CI에서 같은 실패가 있었다(기존 불안정 테스트).

## 바뀐 동작

- `eslint-plugin-unused-imports`가 PnP에서는 peer인 `@typescript-eslint/eslint-plugin`을 찾지 못해 TypeScript를 모르는 기본 규칙으로 돌고 있었다. pnpm에서는 TypeScript용 규칙으로 돌아, 함수 타입 매개변수 이름·`declare module` 보강을 잘못 잡던 `eslint-disable` 주석 5개를 지웠다.
- Vite·Vitest·Storybook의 PnP 경고 숨김 설정, `.yarn/sdks` 기반 에디터 설정, `.vscode/oxfmt.sh`, 배포 job의 `YARN_NODE_LINKER`를 지웠다.

## 대안

- **Yarn `nodeLinker: pnpm`**: 설치 방식만 바꿔 전환 비용이 가장 작지만, Yarn에서 비주류 모드라 자료·생태계 지원이 적고 쉘과의 패키지 매니저 분리도 그대로다.
- **Yarn `nodeLinker: node-modules`**: TS 7 문제는 풀리지만 PnP·pnpm이 막던 선언하지 않은 의존성 사용(hoisting)이 다시 생긴다.
- **그대로 두기**: TS 7·oxlint 타입 기반 lint를 쓸 수 없고 패키지 매니저 둘을 계속 운영한다.

## 결과와 위험

- `apps/web`의 `--webpack`은 PnP 때 Turbopack이 PnP를 지원하지 않아 고정했던 것이다. pnpm에서는 이 제약이 없지만 번들러 교체는 번들 크기·빌드 시간을 다시 재야 해 별도 작업으로 둔다.
- pnpm은 node_modules를 쓰므로 Vercel 빌더와 에디터가 기본 설정으로 동작한다. 대신 PnP처럼 import마다 의존성 선언을 검사하지는 않는다. 선언하지 않은 패키지는 대부분 찾지 못하지만, 루트 devDependency(eslint·typescript·turbo 등)는 상위 `node_modules`를 거쳐 모든 workspace에서 찾을 수 있다. 이 경우는 `pnpm check:boundaries`(turbo boundaries)가 잡는다.
- TS 7 타입 검사와 oxlint 도입은 이 결정 위에서 따로 시도한다(#684의 다음 단계).

## 다시 검토할 조건

- 쉘을 루트 workspace에 넣고 react·react-native가 한 벌씩만 설치되며 `expo install`이 루트 catalog와 충돌하지 않음을 확인하면 쉘을 합친다.
- pnpm 주 버전이 바뀌어 `allowBuilds`·`patchedDependencies` 형식이 달라지면 변조 가드 규칙을 함께 고친다.
