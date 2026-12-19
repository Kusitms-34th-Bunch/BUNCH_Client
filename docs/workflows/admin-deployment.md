# 어드민 배포(Vercel)

운영 어드민(`apps/admin`)은 web과 따로 Vercel 운영 프로젝트(`bunch-admin`)에 올린다. 화면(Vite 정적 파일)만 올리고, 브라우저가 백엔드를 직접 부른다(결정 기록 041). 운영 어드민은 앱 운영과 같은 백엔드를 본다.

## 배포 흐름

`.github/workflows/admin-deploy.yml`이 배포한다. 구조는 Web Deploy와 같으므로 세부 이유(job을 나누는 이유, 결과물 묶음 검사, 토큰을 넘기는 방식, 되돌리기)는 [web-deployment.md](./web-deployment.md)의 「배포 흐름」을 따른다.

- **자동**: develop → main PR이 머지되면(main push) 배포한다. 어드민 빌드에 영향이 있는 경로(`apps/admin/**`, `packages/**`, 루트 패키지 설정)가 바뀔 때만 돈다. 같은 커밋의 main CI(`Frontend CI`)가 성공한 뒤에만 이어진다.
- **수동**: Actions 탭 → Admin Deploy → Run workflow에서 두 가지를 따로 고른다. ① 「Use workflow from」(실행 브랜치)은 반드시 `main`. environment `production`이 main에서 실행된 workflow만 받으므로, develop(기본값)에서 실행하면 입력 ref와 관계없이 거절된다. ② 입력 `ref`에 배포할 커밋·태그·브랜치(기본 `main`, main에 있던 커밋, 그 커밋의 push CI가 성공했어야 함).
- **블루그린 전환**: 백엔드가 `https://admin.bunch.kr`의 쿠키를 담은 요청만 허용하고 다른 출처는 거절하는지 먼저 확인한다. 그다음 새 버전을 운영 주소 없이 올리고(`--skip-domain`), 새 배포 주소에서 `/login`이 열리는지 확인한 뒤에만 운영 주소를 넘긴다(`vercel promote`).
- **빌드 결과물 확인**: 화면(`.vercel/output/static/index.html`)이 있어야 다음 단계로 넘어간다.
- **되돌리기**: 대시보드의 Instant Rollback(또는 이전 배포 promote). 운영 백엔드가 쿠키 인증으로 바뀐 뒤에는 BFF를 쓰던 이전 버전(결정 기록 041 이전)으로 되돌려도 로그인할 수 없다.
- **쿠키 인증 전환 순서**: 운영 백엔드가 바뀌면 BFF를 쓰는 운영 어드민은 로그인이 막힌다. 백엔드를 배포한 직후 Admin Deploy를 실행한다. 먼저 실행하면 출처 설정 확인에서 멈춘다.

| job        | Vercel 토큰 | 저장소 코드 | 하는 일                                                                                                      |
| ---------- | ----------- | ----------- | ------------------------------------------------------------------------------------------------------------ |
| `wait-ci`  | 없음        | 없음        | 배포할 커밋의 main CI 성공 확인                                                                              |
| `settings` | 있음        | 없음        | secret 확인 → 프로젝트 이름(`bunch-admin`) 확인 → `.vercel/project.json`만 다음 job에 넘김                   |
| `build`    | 없음        | 실행        | main 커밋 확인 → 변조 가드 → 설치 → 공개 변수 확인 → `vercel build --prod` → 화면 결과물 확인 → tar로 묶음   |
| `deploy`   | 있음        | 없음        | 묶음 검사 후 풂 → 빈 `apps/admin` 폴더 → 백엔드 출처 설정 확인 → 새 버전 올리기 → 화면 확인 → 운영 주소 전환 |

## Vercel 운영 프로젝트(계정에서 직접, 한 번만)

web과 같은 방법으로 빈 프로젝트만 만든다(저장소 밖 빈 폴더에서 `npm exec --yes -- vercel@65.1.0 project create bunch-admin`, 팀 계정이면 `--scope <팀>`). 로컬 작업 폴더에서 `vercel link`·`deploy`를 실행하지 않는다.

| 항목                                                                 | 값                                                                                                                                                                                                                                                                     |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 프로젝트 이름                                                        | `bunch-admin`(workflow가 이 이름을 확인)                                                                                                                                                                                                                               |
| Git 연결                                                             | 없음(Actions로 배포)                                                                                                                                                                                                                                                   |
| Root Directory                                                       | `apps/admin`                                                                                                                                                                                                                                                           |
| Include source files outside of the Root Directory in the Build Step | 켬                                                                                                                                                                                                                                                                     |
| Node.js Version                                                      | 24.x                                                                                                                                                                                                                                                                   |
| Install / Build Command                                              | `apps/admin/vercel.json`이 지정하므로 덮어쓰지 않는다                                                                                                                                                                                                                  |
| Deployment Protection                                                | Standard Protection(운영 도메인 `admin.bunch.kr`만 공개, 그 밖의 `*.vercel.app` 배포 주소는 보호). Disabled로 끄지 않는다. 끄면 옛 버전이 남은 배포 주소까지 공개된다. 옛 버전에는 BFF가 들어 있다. 접근은 어드민 로그인이 막는다. Git 연결이 없어 preview 배포는 없다 |

### 프로젝트 환경 변수(Production)

쓰지 않는다. BFF가 쓰던 `API_BASE_URL`·`KAKAO_REST_API_KEY`는 쿠키 인증 전환과 새 어드민 배포가 끝나면 지운다.

### GitHub environment `production`

web과 같은 environment를 쓴다(Deployment branches는 `main`으로 제한된 상태). 어드민용으로 아래 값을 더한다. variable은 빌드할 때 화면 코드에 들어가는 공개 값이다. `VITE_API_BASE_URL`·`VITE_KAKAO_JS_KEY`가 비어 있으면 배포가 실패한다.

| 종류     | 이름                           | 값                                                                                                                                                                      |
| -------- | ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| secret   | `VERCEL_ADMIN_PROJECT_ID`      | `bunch-admin` 프로젝트 Settings → General의 Project ID                                                                                                                  |
| secret   | `VERCEL_TOKEN`·`VERCEL_ORG_ID` | web 배포와 같은 값(이미 있음)                                                                                                                                           |
| variable | `VITE_API_BASE_URL`            | 앱 운영과 같은 백엔드 주소(`https://…`)                                                                                                                                 |
| variable | `VITE_KAKAO_JS_KEY`            | 카카오 JavaScript 키(번치 스팟 장소 검색). REST·Admin 키를 넣으면 화면 코드에 공개되므로 넣지 않음. 카카오 디벨로퍼에서 카카오맵을 켜고 `https://admin.bunch.kr`을 등록 |
| variable | `VITE_FEEDBACK_ENDPOINT`       | 쓰지 않는다. 피드백 위젯은 미리보기 전용이라 운영 workflow가 빈 값으로 빌드한다(아래 「미리보기」, [admin-feedback.md](./admin-feedback.md))                            |

## 도메인 `admin.bunch.kr`

1. Vercel `bunch-admin` 프로젝트 Settings → Domains에 `admin.bunch.kr`을 추가한다.
2. Vercel이 보여 주는 레코드(보통 `admin` CNAME → Vercel이 안내하는 주소)를 `bunch.kr` DNS 관리처에 추가한다.
3. 인증서는 Vercel이 자동으로 발급한다.

## 배포 뒤 확인

- `https://admin.bunch.kr/login`이 열리고, 탭 제목이 「BUNCH ADMIN」, 아이콘이 web과 같은지
- 관리자 계정으로 로그인되고 새로고침해도 유지되는지
- 로그인 응답의 쿠키가 `HttpOnly`·`Secure`·`SameSite=Strict`(적어도 `Lax`)이고 `Domain`이 없는지, 로그아웃하면 지워지는지. `SameSite=None`이면 다른 사이트 요청 방어가 출처 검사 하나만 남고, `Domain=.bunch.kr`이면 web 등 다른 하위 도메인에도 관리자 토큰이 간다
- 번치 스팟 등록에서 장소 검색과 사진 저장이 되는지

## 운영 배포 뒤 후속

- CSP 헤더를 `vercel.json`에 둘지 정한다. 카카오 스크립트가 관리자 화면에서 실행되므로, 받는 출처를 확인해 Report-Only부터 시작한다.
- 오류 수집(Sentry)은 web의 개인정보 지움 처리와 같은 기준이 필요해 이번 배포 준비에서 뺐다.

## 미리보기(develop)

공통 규칙(develop 기준, environment `preview`, 토큰, 공개 범위)은 [미리보기 배포](./preview-deployment.md)를 따른다. 여기에는 어드민만의 내용을 둔다.

- **주소**: `https://bunch-admin-dev.vercel.app`(Vercel 프로젝트 `bunch-admin-dev`, 운영 프로젝트와 같은 설정)
- **workflow**: `.github/workflows/admin-preview-deploy.yml`. job 구성과 토큰을 나누는 방식은 운영과 같다. 운영과 다른 점은 다음과 같다.
  - 백엔드 출처 확인 대상이 개발 서버다. 새 버전을 고정 주소 없이 올려 `/login`과 전달 경로를 확인한 뒤에만 고정 주소를 옮기는 것은 운영과 같다.
  - 백엔드 주소를 비워 빌드하고(`VITE_API_BASE_URL`), 빌드 job이 `/api` 전달 규칙을 넣는다.
  - 피드백 위젯 주소를 넣어 빌드한다.
- **백엔드**: 개발 서버(`dev.bunch.kr`)를 쓴다. 빌드 job이 `apps/admin/vercel.json`에 `/api/*` → `https://dev.bunch.kr/api/*` 전달 규칙을 넣는다. 이 규칙은 저장소의 `vercel.json`에 넣지 않아 운영 빌드에 섞이지 않는다.
- **로그인 쿠키**: 브라우저 기준 같은 출처 요청이라, `Domain`이 없는 로그인 쿠키는 미리보기 주소에 저장된다. `vercel.app`은 공개 접미사 목록에 있어 다른 `*.vercel.app` 사이트는 이 쿠키를 읽거나 쓰지 못한다. 개발 서버 쿠키의 속성(`Domain`·`SameSite`)은 아직 실제 응답으로 확인하지 않았다(2026-12-19).
- **개발 서버 출처 허용**: 개발 서버는 어드민 경로(`/api/v1/admin/**`)에서 미리보기 주소 `https://bunch-admin-dev.vercel.app`과 로컬 개발 주소 `http://localhost:5173`([로컬 개발](./local-development.md))을 각각 정확한 주소로 허용하고, 나머지 출처는 거절해야 한다. 패턴(`*.vercel.app`, `bunch-admin-dev*.vercel.app`)으로 허용하면 다른 Vercel 사이트가 로그인한 팀원 권한으로 개발 서버를 부를 수 있다. 그래서 `deploy` job은 두 번 확인한다.
  - 올리기 전: 개발 서버가 허용 출처를 받고 다른 출처(이웃 이름 포함)를 거절하는지 본다. 맞지 않으면 배포를 멈춘다.
  - 올린 뒤, 고정 주소를 옮기기 전: 새 배포 주소의 전달 경로로 보낸 다른 출처의 단순 요청이 403인지 본다.
  - 2026-12-19 기준 개발 서버는 이 주소를 403(`Invalid CORS request`)으로 거절해 아직 로그인할 수 없다.
- **카카오 장소 검색**: 카카오 디벨로퍼에 미리보기 주소를 등록해야 스팟 화면의 장소 검색이 된다. 등록하지 않아도 다른 화면은 쓸 수 있다.
- **environment `preview` 값**: `VERCEL_ADMIN_PREVIEW_PROJECT_ID`(secret, `bunch-admin-dev` 프로젝트 ID, workflow가 이름을 확인), `ADMIN_FEEDBACK_ENDPOINT`(variable, 빌드의 `VITE_FEEDBACK_ENDPOINT`, 비우면 위젯 없음), `ADMIN_KAKAO_JS_KEY`(variable, 빌드의 `VITE_KAKAO_JS_KEY`, 선택, 비우면 장소 검색만 실패).

## 화면 메타데이터

`apps/admin/index.html`에 둔다. 제목은 web(「BUNCH」)과 맞춰 「BUNCH ADMIN」, 아이콘은 web과 같은 그림(`public/favicon.ico`, `public/icons/`), 검색 노출은 막는다(`noindex`). 링크 미리보기 이미지(`public/images/og.png`)는 Figma BUNCH 작업파일의 타일 슬라이드를 1200×675로 내보낸 것이다. 크롤러가 상대 주소를 읽지 못해 `og:image`는 운영 주소로 적는다.
