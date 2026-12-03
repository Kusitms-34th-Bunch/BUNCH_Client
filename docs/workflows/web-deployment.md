# 웹 배포(Vercel)와 홈 화면 앱(PWA)

운영 웹(`apps/web`)은 실제 서버에 연결된 빌드를 Vercel 운영 프로젝트에 올린다. 운영 확인은 배포 주소로 하고, 개발은 로컬 개발 서버로 한다. 앱 쉘은 개발 실행이 `EXPO_PUBLIC_DEV_WEB_URL`(로컬), Release 빌드가 `EXPO_PUBLIC_WEB_URL`(배포 주소)을 연다([mobile-testing.md](./mobile-testing.md)).

## 배포 흐름

`.github/workflows/web-deploy.yml`이 배포한다.

- **자동**: develop → main PR이 머지되면(main push) 배포한다. 웹 빌드에 영향이 없는 변경(문서 등)만 들어오면 실행하지 않는다(`paths`). 같은 커밋의 main CI(`Frontend CI`)가 성공한 뒤에만 다음 단계로 넘어가고, 실패하거나 취소되면 배포하지 않는다(`wait-ci`). CI를 다시 실행해 성공시켰다면 Web Deploy의 실패한 job을 다시 실행하면 이어서 배포된다. main에 연달아 push하면 앞 커밋의 CI가 취소(`cancel-in-progress`)되어 그 배포는 실패로 끝나고, 뒤 커밋이 배포된다. 빌드에 들어가는 필수 공개 변수(`NEXT_PUBLIC_SENTRY_DSN`·`NEXT_PUBLIC_POSTHOG_KEY`·`NEXT_PUBLIC_WS_URL`)가 비어 있으면 빌드 전에 실패한다.
- **수동**: Actions 탭 → Web Deploy → Run workflow에서 「Use workflow from」(실행 브랜치)을 반드시 `main`으로 고른 뒤, 입력 ref에 배포할 커밋을 적는다(기본 main, main에 있던 커밋만). environment `production`이 main에서 실행된 workflow만 받으므로, develop(기본값)에서 실행하면 입력 ref와 관계없이 거절된다. 수동 실행도 ref를 커밋으로 바꿔 그 커밋의 push CI(`Frontend CI`, main·develop)가 성공했는지 확인하고, 실패했거나 기록이 없으면 배포하지 않는다(2026-11-30 #619). 빌드는 확인한 그 커밋을 받아, 실행하는 사이 main이 움직여도 확인한 커밋과 배포하는 커밋이 같다. 배포 요약에 ref와 실제 배포한 커밋을 함께 남긴다. Actions 기록 보관 기간이 지난 오래된 커밋은 기록이 없어 막히므로, 이전 버전으로 돌릴 때는 아래 Instant Rollback을 쓴다. workflow 파일이 기본 브랜치(develop)에 있어야 Actions 탭에 보인다. 루트 설정(`tsconfig.json`, `turbo/**` 등)만 바꾼 변경은 자동 배포되지 않으므로 필요하면 수동 실행한다.
- **블루그린 전환**: 새 버전을 운영 환경 변수로 올리되 운영 주소는 연결하지 않고(`--skip-domain`), 그 배포 주소에서 `/login`과 `/manifest.webmanifest`가 열리는지 확인한 뒤에만 운영 주소를 넘긴다(`vercel promote`). 확인이 실패하면 사용자는 이전 버전을 계속 본다. 보호된 배포 주소는 `vercel curl`이 토큰으로 열어 별도 우회 secret이 필요 없다.
- **실행 조건**: `workflow_run` 트리거는 기본 브랜치(develop) 범위로 돌아 main으로 제한한 environment를 쓰지 못해 쓰지 않는다.
- **되돌리기**: Vercel 배포는 버전마다 그대로 남아 있어, 대시보드의 Instant Rollback(또는 이전 배포 promote)으로 다시 빌드하지 않고 바로 이전 버전으로 돌린다. 이전 커밋을 다시 빌드할 때만 수동 실행을 쓴다.
- **빌드 캐시**: Next.js 빌드 캐시(`apps/web/.next/cache`)를 `pnpm-lock.yaml`·소스 해시를 키로 이어 쓴다. 로컬 기준 캐시 없이 43초, 있을 때 21~23초였다(2026-11-10, CI 효과는 첫 배포 뒤 측정). 캐시는 main과 기본 브랜치(develop)에서 실행된 workflow만 쓸 수 있다. 공급망 사고(의존성·저장소 코드 오염)가 의심되면 Actions → Caches에서 `web-deploy-next-` 캐시를 지운 뒤 다시 배포한다(오염된 컴파일 결과가 캐시에 남을 수 있음).
- 트래픽 일부만 새 버전으로 보내는 점진 배포(카나리)는 Vercel Rolling Releases가 필요하고 현재 요금제(Hobby)에서 쓸 수 있는지 확인하지 않았다.

| job        | Vercel 토큰 | 저장소 코드 | 하는 일                                                                                                                                       |
| ---------- | ----------- | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `settings` | 있음        | 없음        | secret 확인 → 프로젝트 이름(`bunch-web`) 확인 → `.vercel/project.json`만 다음 job에 넘김                                                      |
| `build`    | 없음        | 실행        | main 커밋 확인 → 변조 가드 → 설치 → 빌드 캐시 복원 → `vercel build --prod --standalone` → 결과물에 MSW 코드 없는지 확인 → 결과물을 tar로 묶음 |
| `deploy`   | 있음        | 없음        | 묶음을 검사해 풂 → 빈 `apps/web` 폴더 만들기 → 새 버전 올리기(`--skip-domain`) → 확인 → 운영 주소 전환(`promote`)                             |

- job을 나누는 이유: 같은 job 안에서는 앞 단계(의존성 설치·빌드가 실행하는 코드)가 `$GITHUB_ENV`·`$GITHUB_PATH`로 뒤 단계의 토큰을 가로챌 수 있다. 토큰이 있는 job은 checkout하지 않으므로 pnpm 대신 `npm exec`로 고정 버전 `vercel` CLI(65.1.0)만 실행한다. 버전을 올릴 때는 workflow의 모든 `vercel@`을 함께 바꾼다.
- pnpm은 `node_modules`로 설치해 Vercel의 Next.js 빌더가 `next`를 바로 찾는다(Yarn PnP 때 쓰던 `build` job의 node-modules 우회는 #684에서 뺌)(`pnpm-workspace.yaml`은 그대로).
- 가짜 서버 확인은 빌드 결과물을 본다(`_next` chunk에 `mockServiceWorker`가 있으면 멈춤). 꺼진 빌드는 0개, 켠 빌드는 1개 chunk인 것을 로컬 빌드로 확인했다(2026-11-10).
- 롤백으로 수동 실행하면 그 커밋의 변조 가드·설치 단계가 실행되므로, 가드가 들어오기 전 커밋으로는 다시 빌드하지 않는다(Instant Rollback을 쓴다).
- `--standalone`: 기본 빌드 결과물은 함수가 쓰는 파일(`node_modules` 등)을 복사하지 않고 저장소 경로로 가리켜(`filePathMap`), 저장소가 없는 배포 job에서 "File does not exist"로 실패한다. standalone은 그 파일을 함수 폴더 안에 담는다(2026-11-10 로컬 빌드로 함수 5개 모두 경로 참조 0개 확인, 결과물 86MB).
- 결과물 묶음: 페이지 함수끼리 심볼릭 링크(약 280개)로 공유하는데 `upload-artifact`는 링크를 따라가 복사하므로 tar로 묶어 넘긴다(26MB). 빌드 job은 저장소 코드를 실행하므로 토큰이 있는 배포 job은 묶음을 믿지 않는다. 풀기 전에 모든 경로가 `output/` 아래이고 `..`·절대 경로·하드 링크·특수 파일이 없으며, 심볼릭 링크가 `output/` 안만 가리키고 다른 링크를 거치는 경로가 없는지 직접 검사한다(Python `tarfile` 필터의 알려진 우회 대비). 그다음 `data` 필터로 풀고, 링크가 실제로 가리키는 위치(`realpath`)가 결과물 안인지 다시 확인하고(링크를 거쳐 이어지는 대상, 러너 Python 패치 수준과 무관), 함수 설정(`.vc-config.json`)에 결과물 밖 파일을 가리키는 `filePathMap`이 있으면 멈춘다(CLI가 그 파일을 읽어 올리므로). 실제 결과물은 통과하고 악성 묶음 7가지는 막히는 것을 로컬에서 확인했다(2026-11-10).
- 토큰은 명령 인자(`--token`)로 넘기지 않고 CLI가 읽는 `VERCEL_TOKEN` 환경 변수로만 준다(프로세스 목록에 드러나지 않게).
- 빈 `apps/web` 폴더: CLI가 프로젝트 Root Directory의 존재만 확인하고, 올리는 결과물은 루트 `.vercel/output`이다(Vercel CLI 65.1.0 소스 확인).
- artifact(프로젝트 설정·빌드 결과물)는 저장소를 읽을 수 있는 사람이 받을 수 있어 하루만 보관하고, 프로젝트 환경 변수 파일은 넘기지 않는다.

## Vercel 운영 프로젝트(계정에서 직접, 한 번만)

코드를 올리지 않고 빈 프로젝트만 만든다. 저장소 밖 빈 폴더에서 `npm exec --yes -- vercel@65.1.0 login` 뒤 `npm exec --yes -- vercel@65.1.0 project create bunch-web`(팀 계정이면 `--scope <팀>`)을 실행하고, 아래 설정은 대시보드에서 한다. Project ID는 프로젝트 Settings → General, Team ID(`VERCEL_ORG_ID`)는 팀 Settings → General에서 확인한다. 로컬 작업 폴더에서 `vercel link`·`deploy`를 실행하지 않는다(gitignore 대상 비밀 파일이 올라갈 수 있는지 확인하지 않았다).

| 항목                                                                 | 값                                                                                                                                                                                                                                                                                                                                                                                                               |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 프로젝트 이름                                                        | `bunch-web`(workflow가 이 이름을 확인)                                                                                                                                                                                                                                                                                                                                                                           |
| Git 연결                                                             | 없음(Actions로 배포)                                                                                                                                                                                                                                                                                                                                                                                             |
| Root Directory                                                       | `apps/web`                                                                                                                                                                                                                                                                                                                                                                                                       |
| Include source files outside of the Root Directory in the Build Step | 켬                                                                                                                                                                                                                                                                                                                                                                                                               |
| Node.js Version                                                      | 24.x(`package.json`의 `engines.node >=24`)                                                                                                                                                                                                                                                                                                                                                                       |
| Install / Build Command                                              | `apps/web/vercel.json`이 지정하므로 대시보드에서 덮어쓰지 않는다                                                                                                                                                                                                                                                                                                                                                 |
| Function Region                                                      | `icn1`(서울). 백엔드가 한국이라 BFF 왕복을 줄이려고 지정한다. 이 workflow의 `deploy --prebuilt` 배포에서는 `apps/web/vercel.json`의 `regions`가 적용되지 않아(2026-11-22 배포 뒤에도 `iad1`, 배포 job은 저장소를 받지 않음) 배포 명령의 `--regions icn1`로 지정한다. `vercel.json`의 값은 저장소에서 `--prebuilt` 없이 `vercel deploy`로 올릴 때 쓰인다. 배포 뒤 응답 헤더 `x-vercel-id`(`icn1::icn1::…`)로 확인 |
| Deployment Protection                                                | 앱 쉘과 사용자 폰에서 열려야 하므로 프로덕션 접속에 로그인이 걸리지 않게                                                                                                                                                                                                                                                                                                                                         |

요금제와 계정 소유(개인 Hobby는 비상업 용도)는 팀이 정한다.

### GitHub environment `production`(저장소 Settings → Environments)

모든 job이 이 environment를 쓴다. **Deployment branches를 `main`으로 제한**해 다른 브랜치의 workflow가 secret을 받지 못하게 한다. Required reviewers는 선택이다(켜면 job마다 승인을 요청한다).

| 종류     | 이름                         | 값                                                                                                                                                                                                                                                                                    |
| -------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| secret   | `VERCEL_TOKEN`               | Vercel 계정 Settings → Tokens에서 만든 토큰(가능하면 운영 프로젝트의 팀으로 범위를 좁힘)                                                                                                                                                                                              |
| secret   | `VERCEL_ORG_ID`              | 팀 Settings → General의 Team ID(Hobby도 `team_…` 형태)                                                                                                                                                                                                                                |
| secret   | `VERCEL_WEB_PROJECT_ID`      | 프로젝트 Settings → General의 Project ID                                                                                                                                                                                                                                              |
| secret   | `SENTRY_AUTH_TOKEN`          | 선택. 소스맵 업로드용 Sentry **Organization Auth Token**(업로드 전용 범위, 개인 토큰 아님). 저장소 코드를 실행하는 `build` job에서 보인다                                                                                                                                             |
| variable | `NEXT_PUBLIC_SENTRY_DSN`     | 오류 수집 DSN(공개 값). 환경 이름은 workflow가 `production`으로 고정                                                                                                                                                                                                                  |
| variable | `NEXT_PUBLIC_POSTHOG_KEY`    | 제품 분석 프로젝트 토큰(`phc_…`, 공개 값). 약관에 동의한 회원만 수집한다(ADR 018). 비우면 수집하지 않는다. 기획 요청으로 운영 키를 넣었다(2026-11-10). 개인정보 처리방침(임시 문구)에 수집 항목·국외 이전(PostHog, 미국)을 반영하는 일은 기획에 요청해 두었다                         |
| variable | `NEXT_PUBLIC_WS_URL`         | 실시간(STOMP) 연결 주소(공개 값, 예 `wss://api.example.com/ws`, query 없이). 비우면 번들 공동 편집이 실시간으로 연결되지 않는다. 백엔드 허용 Origin 목록에 웹 주소가 등록돼 있어야 한다(ADR 024)                                                                                      |
| variable | `NEXT_PUBLIC_WS_URL_STAGING` | 선택. TestFlight 테스터용 쉘이 연결하는 개발 백엔드 실시간 주소(#581). 비우면 테스터 빌드는 실시간 연결을 하지 않는다. 개발 백엔드 허용 Origin에 운영 웹 주소가 있어야 한다. `API_BASE_URL_STAGING`(Vercel)과 함께 넣거나 함께 비운다(하나만 있으면 실시간 토큰과 연결 서버가 엇갈림) |
| variable | `NEXT_PUBLIC_POSTHOG_HOST`   | 선택. 비우면 US(`https://us.i.posthog.com`), EU 프로젝트는 `https://eu.i.posthog.com`                                                                                                                                                                                                 |
| variable | `GOOGLE_SITE_VERIFICATION`   | 선택. Google Search Console 「HTML 태그」 방식의 `content` 값(공개 값). 비우면 태그를 넣지 않는다                                                                                                                                                                                     |
| variable | `NAVER_SITE_VERIFICATION`    | 선택. 네이버 서치어드바이저 「HTML 태그」 방식의 `content` 값(공개 값). 비우면 태그를 넣지 않는다                                                                                                                                                                                     |

저장소 수준(Repository secrets)에 같은 이름을 두지 않는다. environment 제한을 거치지 않고 다른 브랜치의 workflow가 받을 수 있다.

### 환경 변수(Vercel 프로젝트 → Settings → Environment Variables, Production)

서버가 실행될 때 읽는 값만 둔다. 빌드에는 쓰지 않는다(빌드 값은 위 environment).

| 변수                   | 값                                                                                                                                                                                                                               |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `API_BASE_URL`         | 운영 백엔드 주소. 서버 전용이라 `NEXT_PUBLIC_`를 붙이지 않는다                                                                                                                                                                   |
| `API_BASE_URL_STAGING` | 선택. TestFlight 테스터용 쉘의 요청만 보낼 개발 백엔드 주소(#581, `docs/workflows/mobile-release-build.md`). 비우면 테스터 빌드도 운영 백엔드를 본다. `NEXT_PUBLIC_WS_URL_STAGING`(GitHub environment)과 함께 넣거나 함께 비운다 |
| `KAKAO_REST_API_KEY`   | 카카오 로컬 API(키워드·주소 검색)의 REST API 키. 번들 위치 검색 BFF(`/api/places/search`)가 서버에서만 읽는다(ADR 027). 비우면 위치 검색이 막힌다                                                                                |

- `NEXT_PUBLIC_API_MOCKING`, `NODE_ENV`는 어디에도 넣지 않는다. 가짜 서버가 켜지거나, 인증 쿠키의 `Secure` 판정(`authCookies.ts`)이 바뀐다.

## 운영 주소 연결

운영 주소는 `app.bunch.kr`이다(2026-11-11, Vercel 프로젝트 `bunch-web`에 연결한 도메인). Vercel 기본 주소는 `bunch-client.vercel.app`이다.

앱 열기 도메인 `open.bunch.kr`도 같은 프로젝트에 붙인다(#489). 초대 진입 페이지의 「초대장 확인하기」가 이 도메인으로 넘겨 유니버셜 링크가 앱을 열게 하고, 앱이 없으면 `next.config.mjs`의 호스트 조건 리다이렉트가 `/invite/*`를 App Store로, 연결 파일을 뺀 나머지 경로를 `app.bunch.kr`로 보낸다. Vercel에서 다른 도메인으로 리다이렉트하는 도메인으로 붙이면 연결 파일(`/.well-known/apple-app-site-association`)까지 리다이렉트돼 Apple이 받지 않으므로 production 도메인 그대로 붙인다. DNS는 CNAME `open` → Vercel이 알려 준 값이다(Cloudflare면 DNS only). 흐름은 `docs/workflows/invite-link-entry.md`.

- 앱 쉘 Release 빌드의 `EXPO_PUBLIC_WEB_URL`에 운영 주소(`https://app.bunch.kr`)를 넣는다(EAS production 환경, `apps/mobile-shell/.env.production.example`).
- 카카오·구글 콘솔에는 웹 도메인을 등록하지 않는다. 소셜 로그인은 앱 쉘의 네이티브 SDK(번들 ID 기준)로만 하고, 웹은 받은 토큰을 같은 도메인의 BFF(`/api/auth/login`)로 넘긴다. 브라우저에서는 소셜 로그인을 할 수 없다.
- 백엔드는 BFF가 서버에서 부르므로 브라우저 CORS 허용 출처 등록이 필요 없다.

## 배포 뒤 확인

- 배포 주소가 폰에서 열리고, 로그인 → 번치 홈까지 실제 서버 데이터로 이동한다.
- Sentry에 운영 환경(`production`) 오류가 들어온다.
- 앱 쉘 Release 빌드가 운영 주소를 연다.
- `/manifest.webmanifest`가 응답한다.
- 배포가 성공하면 별도 workflow(`lighthouse-production.yml`)가 운영 주소를 측정해 릴리스 PR에 댓글을 단다(`docs/workflows/lighthouse.md` 「운영 측정」). 배포 실행 안에서 돌지 않아 배포 캐시·artifact와 섞이지 않는다.

## 홈 화면 추가(PWA)

- 홈 화면에 추가한 웹 앱도 브라우저라서 열면 앱 설치 안내가 보인다(`docs/architecture/routing-and-access.md` 「앱 안에서만 여는 화면」). 아래 매니페스트·아이콘은 그대로 두었다.
- 설치 앱 이름은 매니페스트(`app/manifest.ts`의 `name`·`short_name`)와 iOS(`app/layout.tsx`의 `appleWebApp.title`) 모두 **BUNCH**(`SITE_NAME`)로, 네이티브 앱 이름과 같다.
- 설치한 앱은 `/bunch`(번치 홈)에서 시작하고 주소창 없이(`display: standalone`) 세로로 열린다.
- 아이콘(`apps/web/public/icons`)은 앱 아이콘(`apps/mobile-shell/assets/icon.png`, 1024)을 줄인 것이다. 글리프가 maskable 안전 영역(반지름 40%) 안이라 maskable에도 같은 그림을 쓴다. 앱 아이콘이 바뀌면 같은 파일명으로 다시 만든다.

| 파일                           | 크기      | 쓰이는 곳                                                        |
| ------------------------------ | --------- | ---------------------------------------------------------------- |
| `icon-192.png`, `icon-512.png` | 192·512px | Android 설치 아이콘(매니페스트)                                  |
| `icon-maskable-512.png`        | 512px     | Android 적응형 아이콘(가장자리가 잘려도 되게 중앙 80% 안에 그림) |
| `apple-touch-icon.png`         | 180px     | iOS 홈 화면 아이콘(iOS는 매니페스트 아이콘을 쓰지 않음)          |

- iOS: Safari 공유 메뉴 → 「홈 화면에 추가」. Android: Chrome 메뉴 → 「앱 설치」 또는 「홈 화면에 추가」.
- 매니페스트와 아이콘 파일의 존재는 자동 테스트(`app/manifest.test.ts`)가 확인한다. 실기기에서 이름·아이콘·주소창 없음은 확인하지 않았다.

- 2026-11-22 이 workflow로 운영에 배포했다(2026-11-24 사용자 확인). 빌드에 Vercel 프로젝트 환경 변수를 넘기지 않아도, `deploy --prebuilt`로 올린 서버는 실행할 때 프로젝트의 `API_BASE_URL`을 받아 실서버를 부른다.

## 아직 확인하지 않은 것

- `public/mock/photos`(WebP 약 5MB, 시연 사진)가 운영 배포에도 정적 파일로 올라간다([가짜 서버와 서버 연동 현황](./mock-server-status.md)).
- 운영에 그대로 올라가는 샘플 동작은 없다(2026-11-24 확인). [가짜 서버와 서버 연동 현황](./mock-server-status.md)의 샘플 표에 남은 장소 검색은 가짜 서버를 켤 때만 샘플이고, 운영은 실제 BFF를 쓴다.
- 미리보기(스테이징) 배포는 없다. 로컬 서버 없이 develop을 실기기로 확인해야 하면 추가한다.
