# 038: web 번들러를 webpack에서 Turbopack으로 바꾼다

- 상태: accepted(2026-12-02 #685 머지)
- 기록일: 2026-12-02
- 구현 상태(2026-12-02 #684): `apps/web`의 `dev`·`build`가 Turbopack(Next 16.4 기본)으로 돈다. React DevTools MCP용 `dev:mcp`만 webpack 개발 서버다.
- 선행: [035](./035-pnpm-workspace.md)(Turbopack은 Yarn PnP를 지원하지 않아 `--webpack`을 고정했음)

## 배경

- `--webpack`은 PnP 때문에 고정했던 것이라 pnpm 전환으로 이유가 사라졌다.
- 웹 운영 빌드가 CI에서 가장 오래 걸리는 단계였다.

## 결정

- `dev`·`build`에서 `--webpack`을 지운다.
- React DevTools MCP는 Next 개발 도구보다 먼저 hook에 붙어야 해 클라이언트 진입점 맨 앞에 넣는데(`docs/agent/react-devtools-mcp.md`), Turbopack에는 진입점을 바꾸는 설정이 없고 `instrumentation-client`는 늦다. 그래서 MCP를 쓸 때만 `pnpm --filter @app/web dev:mcp`(`next dev --webpack`)를 띄우고, `next.config.mjs`의 `webpack()` 설정은 그 경로에만 남긴다.
- `msw/browser`는 node 조건 export가 `null`이라 Turbopack이 클라이언트 컴포넌트를 서버 렌더용으로 컴파일할 때 찾지 못한다(가짜 서버 빌드만 해당). `turbopack.resolveAlias`의 조건부 별칭으로 브라우저는 msw 파일, 그 밖은 빈 모듈(`src/mocks/mswBrowserServerStub.ts`)을 가리킨다. webpack 설정의 `msw/browser: false`와 같은 역할이다.
- 번들 크기 보고의 모듈별 표는 webpack 전용 `@next/bundle-analyzer` 대신 Turbopack 전용 `next analyze --output`·`export`(`apps/web/scripts/export-bundle-analysis.mjs`)로 만든다. 공통 첫 로드 JS는 layout 청크 이름 대신 client reference manifest의 `entryJSFiles`로 센다.

## 측정(2026-12-02, 같은 Mac, Node 24.18.0, `NEXT_SKIP_TYPECHECK=true`, `.next` 지우고 한 번씩)

| 항목                                                       | webpack                 | Turbopack               |
| ---------------------------------------------------------- | ----------------------- | ----------------------- |
| 운영 빌드                                                  | 78.6~98.2초 / 2.3~2.6GB | 26.7~31.6초 / 1.8~2.1GB |
| 전체 클라이언트 JS(gzip)                                   | 2,825.1KB               | 2,806.0KB               |
| 첫 진입 JS 전송량 `/bunch`(가짜 서버, Chromium, 캐시 없음) | 629.4KB(61개)           | 609.4KB(44개)           |
| 첫 진입 JS 전송량 `/feed`                                  | 628.6KB(60개)           | 601.1KB(36개)           |
| 첫 진입 JS 전송량 `/my`                                    | 594.5KB(51개)           | 545.8KB(40개)           |
| 첫 진입 JS 전송량 `/photos`                                | 666.2KB(58개)           | 638.7KB(41개)           |

- 빌드 시간은 약 3분의 1, 최대 메모리도 줄었다. 화면이 처음 받는 JS 전송량은 같거나 조금 줄었고 요청 수가 크게 줄었다.
- `entryJSFiles`로 센 공통 첫 로드 JS는 webpack 171.6KB, Turbopack 408.5KB로 2.4배였다. 하지만 브라우저로 잰 실제 전송량은 위처럼 줄었다. webpack의 `entryJSFiles`가 layout이 실제로 받는 공유 청크를 다 담지 않아 생긴 차이라, 이 지표는 번들러끼리 비교하지 않는다.

## 결과와 위험

- CI 번들 크기 기준선은 develop의 webpack 결과라 이 PR과 머지 직후 첫 비교는 공통 첫 로드 JS·모듈별 표가 크게 다르게 나온다(경고만, 실패 아님). 머지 뒤 develop push가 Turbopack 기준선을 새로 저장한다.
- 모듈별 표의 크기는 `next analyze`가 따로 컴파일해 잰 모듈별 압축 크기라 webpack 분석기 값과 비교하지 않는다.
- Sentry 소스맵 업로드는 토큰이 있는 배포 빌드에서만 확인할 수 있다(로컬 미검증, 2026-12-03 기준 운영에서도 미확인).
- 모듈별 표를 만드는 `next analyze`는 빌드와 별도로 다시 컴파일해, web을 빌드하는 CI마다 수십 초가 더 든다(로컬 약 20~47초). 빌드 산출물은 바꾸지 않는다(전후 해시 같음).
- `dev:mcp`의 webpack 경로는 어떤 CI에서도 돌지 않아, 깨져도 MCP를 쓸 때에야 드러난다.
- 가짜 서버를 끈 운영 빌드의 클라이언트 청크에 msw·가짜 서버 코드가 없음을 확인했다(2026-12-03).
- 예전 Rspack 시험(2026-11-10, `package-management.md`)의 "공통 JS 약 3배"도 같은 이름 기반 지표로 잰 값이라, 다시 볼 때는 브라우저 전송량으로 비교한다.

## 다시 검토할 조건

- Turbopack에서 진입점 앞에 모듈을 넣는 방법이 생기면 `dev:mcp`와 `webpack()` 설정을 지운다.
- 배포 빌드에서 Sentry 소스맵·WASM·CSP 문제가 생기면 `--webpack`으로 되돌리고 원인을 기록한다.
