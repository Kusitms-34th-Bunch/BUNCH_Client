# Landing Workspace

Root `AGENTS.md`와 `docs/agent/bootstrap.md`를 먼저 따른다. 이 문서는 서비스 소개 랜딩 페이지의 추가 경계만 정의한다.

- 로그인 없이 보는 정적 공개 페이지다. 백엔드 API, 인증, 서버 상태 라이브러리를 넣지 않는다.
- `src/app`은 route, layout, metadata, 전역 스타일을 담당한다. 스크롤로 이어지는 장면은 `src/features/scenes`(장면마다 `intro`처럼 폴더 하나, 전체 틀과 스크롤 연결은 바로 아래), 헤더처럼 장면 밖에서도 쓰는 것은 `src/shared`에 둔다.
- 시안 길이는 `unit-stage` 안에서 Tailwind 숫자로 그대로 쓴다(`w-572` = 시안 572px). `w-[572px]`처럼 px 임의 값으로 쓰면 커밋할 때 `check:tailwind --fix`가 1rem=16px 기준으로 바꿔(`w-143`) 크기가 1/4이 되므로 쓰지 않는다. 스크롤 길이는 `src/features/scenes/lib/scrollPace.ts`에서만 바꾼다.
- 색, 간격, 모서리, 글자 스타일은 랜딩 전용 토큰(`tokens/tokens.json`)을 쓴다. 디자인 시스템 토큰은 불러오지 않는다. JSON을 바꾸면 `pnpm --filter @app/landing tokens:build`로 `tokens.css`를 다시 만들고, CSS는 직접 고치지 않는다.
- 장면 사진은 `src/features/scenes/<장면 이름>/`에 두고, 사진 내용이 아니라 역할로 이름 짓는다(`intro/photo.webp`). 여러 장면에 이어지는 사진은 처음 나오는 장면에 한 장만 둔다. 주소로 직접 쓰는 아이콘과 영상 프레임은 `public/`에 둔다.
- 사진은 Figma 원본 크기에서 화질 85 WebP로 한 번만 압축하고 `next/image`의 `unoptimized`로 보낸다. Next.js가 크기를 다시 줄이면 선명도가 절반 이하로 떨어진다(2026-12-19 측정). 원본 파일은 저장소에 올리지 않는다.
- 기술 선택(GSAP, Lenis, three.js, WebP 프레임)과 쓰는 범위는 `docs/decisions/records/042-landing-workspace-and-motion-stack.md`를 따른다. 라이브러리는 실제로 쓰는 작업에서 설치한다.
- 검증은 변경 범위에 맞춰 `pnpm --filter @app/landing test`, `lint`, `typecheck`, `build` 중 필요한 명령을 선택한다.
