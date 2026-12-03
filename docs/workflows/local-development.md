# Local Development

## Runtime

- Node.js: root `package.json`의 `engines`
- Package manager: root `package.json`의 `packageManager`에 명시된 pnpm 11(Corepack이 고름)
- 예외: `apps/mobile-shell`은 자체 `package.json`에 명시된 pnpm 사용
- Task runner: `turbo.json`

의존성 또는 `pnpm-lock.yaml`을 바꾼 뒤에는 `pnpm install`을 명시적으로 실행한다.

## Environment variables

- 예시 파일(`*.example`)만 커밋하고 실제 `.env*` 값은 커밋하지 않는다.
- Next.js의 `NEXT_PUBLIC_*`, Vite의 `VITE_*`, Expo의 `EXPO_PUBLIC_*`는 클라이언트 번들에 노출한다. 비밀값은 이 접두사를 사용하지 않는다.
- 각 앱의 `build` task는 해당 앱의 `.env*` 변경을 Turbo cache input으로 포함한다.
- 로컬 web은 개발 백엔드(`API_BASE_URL=https://dev.bunch.kr`, `apps/web/.env.example`)를 본다. 운영 백엔드는 운영 배포(Vercel)에만 둔다(#581). 실시간 연결도 개발 백엔드 주소(`NEXT_PUBLIC_WS_URL`)로 맞춘다.

## Applications

| Workspace    | Dev command                    | Port              |
| ------------ | ------------------------------ | ----------------- |
| `@app/web`   | `pnpm --filter @app/web dev`   | Next default port |
| `@app/admin` | `pnpm --filter @app/admin dev` | `5173`            |

admin은 Vite `strictPort`를 사용한다. E2E는 같은 `5173` 포트를 사용한다.

admin 개발 서버는 BFF(`/api/*`)도 함께 띄운다(결정 기록 039). 백엔드 주소를 `apps/admin/.env.local`의 서버 전용 변수 `API_BASE_URL`(예: `https://dev.bunch.kr`)에 둔다. 없으면 BFF가 503을 돌려 로그인할 수 없다. 번치 스팟 장소 검색은 같은 파일의 `KAKAO_REST_API_KEY`(web과 같은 카카오 REST 키)를 쓰고, 없으면 장소 검색만 503이다. 의존성이 바뀌면(예: `pnpm install` 뒤) 켜 둔 개발 서버를 껐다 켠다. 그대로 두면 옛 사전 번들을 찾다 화면이 「Outdated Optimize Dep(504)」로 멈춘다.

web 개발 서버와 운영 빌드는 Turbopack이다. React DevTools MCP로 렌더를 확인할 때만 `pnpm --filter @app/web dev:mcp`(webpack 개발 서버)를 띄운다(`docs/agent/react-devtools-mcp.md`, 결정 기록 038).

에디터(VS Code)는 `.vscode/extensions.json`의 추천 확장을 쓴다. oxc 확장이 포맷(oxfmt)과 lint(oxlint) 진단을 맡는다. `.vscode/settings.json`이 lint를 켜고(`oxc.enable.oxlint`), 쓰이지 않는 disable 주석을 경고하며(`oxc.unusedDisableDirectives`), 저장할 때 `source.fixAll.oxc`로 고칠 수 있는 문제를 고친다. 확장은 각 workspace의 `.oxlintrc.json`과 `node_modules`의 oxlint·tsgolint를 자동으로 찾는다. 자체 규칙(JS 플러그인)은 시스템 Node로 돌아, VS Code를 Node 24가 PATH에 있는 터미널에서 열지 않으면 그 규칙만 빠질 수 있다. 에디터에서 진단이 실제로 뜨는지는 아직 확인하지 않았다(#684). 확실한 판정은 `pnpm lint`와 커밋 때 `lint-staged`가 낸다. TypeScript는 저장소의 TS 6(`node_modules/typescript/lib`)을 쓴다(타입 검사 CLI만 TS 7, 결정 기록 036).

모바일 쉘은 웹 서버(`3000`)와 Metro(`8081`)를 함께 사용한다.
최초 빌드·시뮬레이터·실기기·Expo Go 실행은 [모바일 앱 실행과 테스트](./mobile-testing.md)를 따른다.

## Targeted verification

- `apps/web/**`: `pnpm --filter @app/web lint`, `typecheck`, `test`, 필요 시 `build`
- `apps/admin/**`: `pnpm --filter @app/admin lint`, `typecheck`, `test`, 필요 시 `build`
- `packages/design-system/**`: `lint`, `typecheck`, `test`, 필요 시 `build-storybook`
- `turbo/generators/**`: `pnpm gen:ds-component`의 sample 생성 또는 관련 generator check, `pnpm check:generated`, `pnpm format:check`
- `e2e/**`: `pnpm e2e:typecheck`, `pnpm e2e`
- 문서·agent 구조: `pnpm check:agent-docs`, `pnpm format:check`

변경 범위가 넓거나 PR 전 전체 확인이 필요하면 `pnpm verify`를 사용한다. 최종 보고에는 실제 실행한 명령만 적는다.

UI 변경은 가능한 경우 해당 app을 실행해 keyboard, focus, loading·error·empty 상태와 좁은 viewport·긴 텍스트를 수동 확인한다. screenshot은 시각 회귀를 보조할 수 있지만 동작 검증을 대신하지 않는다. agent가 브라우저를 직접 열어 확인하려면 `docs/agent/agent-browser-mcp.md`를 확인한다.
