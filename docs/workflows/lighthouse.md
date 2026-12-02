# Lighthouse 측정

web의 로딩·접근성·권장사항·SEO 점수를 PR마다(`lighthouse.yml`)와 운영 배포 뒤(`lighthouse-production.yml`) 잰다. 성능 개선 판단 기준은 `docs/workflows/performance.md`, workflow 목록은 `docs/workflows/ci.md`를 본다.

## Lighthouse 결과 댓글

`lighthouse.yml`은 PR의 web을 배포하지 않고 runner 안에서 측정한다. 운영 배포는 `main` push 때만 되어 PR의 변경이 배포 주소에 없고, PR 미리보기 배포는 Vercel 토큰과 접속 보호 우회가 필요하기 때문이다. 운영 주소는 배포 뒤 따로 잰다(아래 「운영 측정」).

- 측정 묶음은 matrix `measure`의 두 job이다. 빌드가 달라 동시에 돌린다.
  - `public`(공개 페이지): 운영 빌드로 로그인 없이 열리는 `/invite/<토큰>`을 잰다.
  - `signed-in`(로그인 화면): `NEXT_PUBLIC_API_MOCKING=enabled` 빌드로 `/feed`, `/bunch`, `/my`를 잰다. 로그인 여부는 화면이 세션 요청으로 정하는데(`proxy.ts`는 CSRF 검사만 함), 가짜 서버가 이 요청에 시작 데이터의 계정으로 답해 쿠키 없이 로그인 상태가 그려진다. 가짜 서버 코드와 준비 대기(`ApiMockingGate`)가 들어가 성능 절대값은 운영과 다르므로, 댓글에 그 사실을 적고 기준선 대비 변화로 회귀를 본다. 이 빌드는 PostHog 수집을 끈다(`shared/config/posthog.ts`).

- 순서: 변조 가드 → 설치 → CI build job이 저장한 Next 빌드 캐시 복원(저장하지 않음) → `pnpm --filter @app/web build`(`NEXT_SKIP_TYPECHECK`) → 모든 요청에 401만 주는 API stub(127.0.0.1:3399)과 `next start`(127.0.0.1:3300, `API_BASE_URL`은 stub) → `@lhci/cli collect`(runner의 Chrome, 페이지마다 따로 재서 한 페이지가 열리지 않아도 나머지는 잼, 페이지당 1번, `--settings.locale=ko`, HTML 리포트용 전체 페이지 스크린샷은 끔) → `scripts/report-lighthouse.mjs`.
- `public` 묶음의 화면(설치 안내·초대장)은 세션 결과와 상관없이 그려지지만, stub은 서버 기동 확인 단계가 쓰므로 그대로 둔다. stub은 로그인 전 상태만 흉내 내므로 실제 백엔드 응답 시간은 점수에 들어가지 않는다.
- `/intro`·`/login`은 뺐다. 측정 브라우저는 앱 쉘이 아니라 둘 다 앱 설치 안내 화면이고(`docs/architecture/routing-and-access.md` 「앱 안에서만 여는 화면」), 실제 사용자가 웹에서 쓰는 화면이 아니다. 안내 화면은 첫 HTML에 보이는 글자가 없고 모든 요소가 투명도 0에서 나타나 `NO_FCP`로 간헐적으로 측정되지 않았다(2026-11-26 로컬 재현, 일반 Chrome에서는 첫 그리기 약 0.4초). 초대 토큰은 버튼을 눌러야 확인하므로 가짜 토큰으로도 실제 초대 링크의 첫 화면과 같다. 페이지는 matrix의 `urls`에서 바꾼다.
- 댓글은 묶음마다 페이지별 점수(성능·접근성·권장사항·SEO), develop 기준선과의 차이, 점수에 반영되는 항목 중 통과하지 못한 것(감점이 큰 순 5개)이다. 측정하지 못한 항목(예: `NO_LCP`)은 이유를 한 줄로, 열리지 않은 페이지는 「측정하지 못한 페이지」로 적는다. 전체 리포트는 artifact `lighthouse-report-<묶음>`(7일)에 있다.
- 페이지당 1번 측정이라 성능 점수는 실행마다 흔들린다. 그래서 성능은 기준선과 10점 미만 차이를 표시하지 않고(`NOISE`), 어떤 점수도 PR을 실패시키지 않는다. 2026-11-15 같은 코드를 두 번 측정했을 때 `/invite` 성능이 75와 69로 6점 차이가 났다. 접근성·권장사항·SEO는 두 실행에서 같았다. 기준선이 쌓이면 흔들리는 폭을 다시 보고 이 값을 조정한다.
- 기본 측정은 느린 4G·CPU 4배를 계산으로 흉내 내는 방식(`simulate`)이라, 큰 글꼴 파일이 LCP를 실제보다 크게 늘린다.
  - 2026-12-01 `/invite`에서 이 방식은 LCP 10.7초였다. 같은 조건을 실제로 거는 방식(`--settings.throttlingMethod=devtools`)으로 재면 1.7초였다.
  - 원인은 앱 화면 글꼴(1.3MB)이었다. 초대장만 동적 서브셋으로 바꾸면 계산 방식에서는 LCP가 3~5초로 줄었다.
  - 하지만 실제 방식에서는 3.0초로 오히려 늦어져 채택하지 않았다(결정 013 유지).
  - LCP가 크게 바뀌면 개선을 판단하기 전에 실제 방식으로 다시 잰다.
- 서버 기동·Lighthouse·보고가 실패해도 체크는 실패하지 않고, 그 묶음 자리를 「이번 커밋은 측정하지 못했습니다」로 덮어써 이전 커밋의 결과가 남아 보이지 않게 한다. web 빌드 실패만 체크를 실패시킨다(같은 실패를 `Frontend CI`의 Build도 알린다). `next start` 로그는 artifact에 함께 올린다.
- 기준선은 `develop` push 측정이 묶음마다 Actions 캐시(`lighthouse-<OS>-<묶음>-develop-<SHA>`)로 저장한다. 한 페이지라도 측정하지 못하면 갱신하지 않고 이전 기준선을 유지한다(체크는 실패하지 않음). PR은 base 커밋의 결과(없으면 develop의 가장 최근 결과)와 비교한다. PR마다 develop을 다시 빌드하지 않는다.
- 저장소 코드를 실행하는 `measure` job은 읽기 권한만 쓰고, 댓글은 코드를 checkout하지 않는 `comment` job(`pull-requests: write`)이 artifact를 받아 쓴다. 포크·Dependabot PR은 댓글을 건너뛴다.
- 로컬 재현은 `.env.local`의 값이 섞이지 않게 CI와 같은 환경 변수로 한다. `SENTRY_AUTH_TOKEN= NEXT_PUBLIC_SENTRY_DSN= NEXT_PUBLIC_POSTHOG_KEY= NEXT_SKIP_TYPECHECK=true pnpm --filter @app/web build`, workflow의 「Start web」과 같은 401 stub을 띄우고 `API_BASE_URL=http://127.0.0.1:3399 pnpm --filter @app/web exec next start --hostname 127.0.0.1 --port 3300`, 그 뒤 `pnpm dlx @lhci/cli@0.15.1 collect --url=http://127.0.0.1:3300/invite/lighthouse-check --numberOfRuns=1 --settings.locale=ko`와 `node scripts/report-lighthouse.mjs`를 실행한다. 이 조건의 2026-11-15 로컬(macOS, Next 빌드 캐시 있음) 측정은 빌드 26초, 기동·페이지 2개 측정·보고 29초다. runner는 코어 수와 캐시 상태가 달라 시간이 다르다.

## 운영 측정

- `lighthouse-production.yml`은 `Web Deploy` 실행이 성공으로 끝난 뒤(`workflow_run`) 운영 주소(`https://app.bunch.kr`)를 잰다. 대상은 `/invite/<토큰>`이고(앱 설치 안내는 위와 같은 이유로 뺌) 페이지당 3번 잰 뒤 성능 중앙값 실행 하나로 보고한다. 실제 CDN·이미지 최적화·캐시 헤더·백엔드 응답이 들어간 점수다.
- 배포 workflow와 실행을 나눴다. lockfile 밖 도구(`pnpm dlx`로 받는 Lighthouse)가 배포 실행의 `main` 범위 캐시나 배포 묶음 artifact에 닿지 않게 하려는 것이다. 측정이 배포 동시 실행 그룹(`web-deploy`)을 점유해 다음 배포를 기다리게 하지도 않는다. `workflow_run`은 기본 브랜치(develop)의 workflow 파일로, develop 범위에서 실행된다.
- Vercel 토큰과 environment가 없고, 저장소는 `package.json`·`pnpm-workspace.yaml`·보고 스크립트만 받아 설치·빌드하지 않는다. 측정·보고 실패는 배포 결과에 영향이 없고, 배포가 실패한 실행은 재지 않는다.
- 운영 기준선은 3번 다 잰 페이지만 갱신하고, 열리지 않거나 일부만 잰 페이지는 이전 값을 유지한다(보고에 「일부만 측정한 페이지」로 표시).
- 배포가 연달아 일어나면 앞 배포의 측정·댓글은 취소되고 마지막 배포만 잰다(`cancel-in-progress`).
- 기준선은 직전 운영 측정이다(캐시 `lighthouse-<OS>-production-<run id>-<시도>`, 배포마다 갱신). 같은 배포를 다시 실행하면 그 배포의 앞선 측정과 비교된다.
- 결과는 실행 요약과 develop → main 릴리스 PR의 댓글 하나로 남긴다. 릴리스 PR은 배포한 커밋(`workflow_run.head_sha`)을 머지 커밋으로 가진 `main` 대상 PR로 찾는다. 머지 커밋은 develop에 없어서 커밋으로 PR을 찾는 API는 머지된 PR을 돌려주지 않는다. 댓글은 checkout하지 않는 `comment` job(`pull-requests: write`)이 쓰고, 수동 배포(`workflow_dispatch`)는 실행 요약만 남긴다.
- 로그인 전 방문이라 제품 분석에는 들어가지 않는다(약관에 동의한 회원만 수집, ADR 018).
- 운영 서버의 로그인 뒤 화면은 재지 않는다. 브라우저 로그인이 없고 개발용 로그인은 운영에서 막혀 있다. 측정 방식은 `docs/decisions/records/023-production-signed-in-lighthouse.md`(accepted)대로 운영은 실제 사용자 web vitals 수집으로 본다.
