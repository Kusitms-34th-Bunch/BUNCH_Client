# Landing Workspace

Root `AGENTS.md`와 `docs/agent/bootstrap.md`를 먼저 따른다. 이 문서는 서비스 소개 랜딩 페이지의 추가 경계만 정의한다.

- 로그인 없이 보는 정적 공개 페이지다. 백엔드 API, 인증, 서버 상태 라이브러리를 넣지 않는다.
- `src/app`은 route, layout, metadata를 담당한다.
- 기술 선택(GSAP, Lenis, three.js, WebP 프레임)과 쓰는 범위는 `docs/decisions/records/042-landing-workspace-and-motion-stack.md`를 따른다. 라이브러리는 실제로 쓰는 작업에서 설치한다.
- 검증은 변경 범위에 맞춰 `pnpm --filter @app/landing test`, `lint`, `typecheck`, `build` 중 필요한 명령을 선택한다.
