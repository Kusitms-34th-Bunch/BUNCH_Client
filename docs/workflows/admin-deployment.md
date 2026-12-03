# 어드민 배포(Vercel)

운영 어드민(`apps/admin`)은 web과 따로 Vercel 운영 프로젝트(`bunch-admin`)에 올린다. 화면(Vite 정적 파일)과 BFF(`api/bff.ts` → `server/bff.ts`)가 같은 배포에 함께 올라간다(결정 기록 039). 운영 어드민은 앱 운영과 같은 백엔드를 본다.

어드민 API 연동 PR(#713 신고·#715 회원・번치·#718 번치 스팟·#720 정리)은 2026-12-03 develop에 모두 머지됐다. 첫 운영 배포는 이 내용이 develop에서 main으로 올라갈 때 한다. 장소 검색(`KAKAO_REST_API_KEY`)은 #718부터 쓰므로 그 전에 환경 변수를 넣어 둔다.

## 배포 흐름

`.github/workflows/admin-deploy.yml`이 배포한다. 구조는 Web Deploy와 같으므로 세부 이유(job을 나누는 이유, 결과물 묶음 검사, 토큰을 넘기는 방식, 되돌리기)는 [web-deployment.md](./web-deployment.md)의 「배포 흐름」을 따른다.

- **자동**: develop → main PR이 머지되면(main push) 배포한다. 어드민 빌드에 영향이 있는 경로(`apps/admin/**`, `packages/**`, 루트 패키지 설정)가 바뀔 때만 돈다. 같은 커밋의 main CI(`Frontend CI`)가 성공한 뒤에만 이어진다.
- **수동**: Actions 탭 → Admin Deploy → Run workflow에서 두 가지를 따로 고른다. ① 「Use workflow from」(실행 브랜치)은 반드시 `main`. environment `production`이 main에서 실행된 workflow만 받으므로, develop(기본값)에서 실행하면 입력 ref와 관계없이 거절된다. ② 입력 `ref`에 배포할 커밋·태그·브랜치(기본 `main`, main에 있던 커밋, 그 커밋의 push CI가 성공했어야 함).
- **블루그린 전환**: 새 버전을 운영 주소 없이 올리고(`--skip-domain`), 그 배포 주소에서 `/login`이 열리고 `/api/v1/admin/me`가 쿠키 없이 BFF 자신의 401(`BFF_UNAUTHENTICATED`)을 주는지(BFF 함수가 올라갔는지) 확인한 뒤에만 운영 주소를 넘긴다(`vercel promote`). 쿠키가 없으면 BFF는 백엔드를 부르기 전에 401을 주므로, `API_BASE_URL` 누락은 이 확인으로 잡지 못한다(배포 뒤 로그인으로 확인).
- **빌드 결과물 확인**: 화면(`.vercel/output/static/index.html`)과 BFF 함수(`.vercel/output/functions/api`)가 둘 다 있어야 다음 단계로 넘어간다.
- **BFF 함수 경로**: 함수는 `api/bff.ts` 하나이고 `vercel.json` rewrite(`/api/(.*)` → `/api/bff`)가 모든 `/api/*`를 보낸다. 파일 이름 catch-all(`api/[...path].ts`)은 Next.js가 아니면 한 단계 경로만 받아 `/api/v1/admin/me`가 404였다(2026-12-03 첫 운영 배포 실패). BFF는 rewrite 뒤에도 원래 경로를 받는다고 보고 판단하는데, 이는 Vercel 동작이라 저장소 테스트로 보장하지 못한다. 배포 workflow의 새 버전 확인(`/api/v1/admin/me` → `BFF_UNAUTHENTICATED`)이 이를 검증하므로 그 단계를 지우지 않는다. destination에 경로·쿼리를 붙이지 않는다(원래 쿼리에 섞여 백엔드로 넘어감).
- **BFF 함수 import**: Vercel은 `api/`·`server/` 파일을 묶지 않고 파일별 `.js`로 바꿔 ESM(`"type": "module"`)으로 실행한다. 함수가 거치는 상대 import에는 `.js`를 붙인다(없으면 실행 때 `ERR_MODULE_NOT_FOUND`, 2026-12-03 로컬 `vercel build`로 재현).
- **함수 지역**: `--prebuilt` 배포는 `vercel.json`의 `regions`가 적용되지 않아 배포 명령에 `--regions icn1`을 붙인다. 배포 뒤 응답 헤더 `x-vercel-id`(`icn1::icn1::…`)로 확인한다.
- **되돌리기**: 대시보드의 Instant Rollback(또는 이전 배포 promote).

| job        | Vercel 토큰 | 저장소 코드 | 하는 일                                                                                                     |
| ---------- | ----------- | ----------- | ----------------------------------------------------------------------------------------------------------- |
| `wait-ci`  | 없음        | 없음        | 배포할 커밋의 main CI 성공 확인                                                                             |
| `settings` | 있음        | 없음        | secret 확인 → 프로젝트 이름(`bunch-admin`) 확인 → `.vercel/project.json`만 다음 job에 넘김                  |
| `build`    | 없음        | 실행        | main 커밋 확인 → 변조 가드 → 설치 → `vercel build --prod --standalone` → 화면·함수 결과물 확인 → tar로 묶음 |
| `deploy`   | 있음        | 없음        | 묶음 검사 후 풂 → 빈 `apps/admin` 폴더 → 새 버전 올리기 → 확인 → 운영 주소 전환                             |

## Vercel 운영 프로젝트(계정에서 직접, 한 번만)

web과 같은 방법으로 빈 프로젝트만 만든다(저장소 밖 빈 폴더에서 `npm exec --yes -- vercel@65.1.0 project create bunch-admin`, 팀 계정이면 `--scope <팀>`). 로컬 작업 폴더에서 `vercel link`·`deploy`를 실행하지 않는다.

| 항목                                                                 | 값                                                                                                                                                                                                                                                                                                                                       |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 프로젝트 이름                                                        | `bunch-admin`(workflow가 이 이름을 확인)                                                                                                                                                                                                                                                                                                 |
| Git 연결                                                             | 없음(Actions로 배포)                                                                                                                                                                                                                                                                                                                     |
| Root Directory                                                       | `apps/admin`                                                                                                                                                                                                                                                                                                                             |
| Include source files outside of the Root Directory in the Build Step | 켬                                                                                                                                                                                                                                                                                                                                       |
| Node.js Version                                                      | 24.x                                                                                                                                                                                                                                                                                                                                     |
| Install / Build Command                                              | `apps/admin/vercel.json`이 지정하므로 덮어쓰지 않는다                                                                                                                                                                                                                                                                                    |
| Function Region                                                      | `icn1`(배포 명령이 지정)                                                                                                                                                                                                                                                                                                                 |
| Deployment Protection                                                | Standard Protection(운영 도메인 `admin.bunch.kr`만 공개, 그 밖의 `*.vercel.app` 배포 주소는 보호). Disabled로 끄지 않는다. 끄면 옛 버전 BFF가 남은 배포 주소까지 공개된다. 접근은 어드민 로그인이 막는다. Git 연결이 없어 preview 배포는 없고, 켜게 되면 `API_BASE_URL`을 Production·Preview로 나누고 fork PR 배포는 끈다(결정 기록 039) |

### 프로젝트 환경 변수(Production)

서버 전용 값이라 `VITE_`를 붙이지 않는다. 빌드가 아니라 BFF 함수가 실행할 때 읽는다.

| 이름                 | 값                                                                                 |
| -------------------- | ---------------------------------------------------------------------------------- |
| `API_BASE_URL`       | 앱 운영과 같은 백엔드 주소. 없으면 BFF가 503을 돌려 로그인할 수 없음               |
| `KAKAO_REST_API_KEY` | 카카오 REST 키(web과 같은 키). 번치 스팟 연동(#718)부터 씀. 없으면 장소 검색만 503 |

### GitHub environment `production`

web과 같은 environment를 쓴다(Deployment branches는 `main`으로 제한된 상태). 어드민용으로 secret 하나만 더한다.

| 종류   | 이름                           | 값                                                     |
| ------ | ------------------------------ | ------------------------------------------------------ |
| secret | `VERCEL_ADMIN_PROJECT_ID`      | `bunch-admin` 프로젝트 Settings → General의 Project ID |
| secret | `VERCEL_TOKEN`·`VERCEL_ORG_ID` | web 배포와 같은 값(이미 있음)                          |

## 도메인 `admin.bunch.kr`

1. Vercel `bunch-admin` 프로젝트 Settings → Domains에 `admin.bunch.kr`을 추가한다.
2. Vercel이 보여 주는 레코드(보통 `admin` CNAME → Vercel이 안내하는 주소)를 `bunch.kr` DNS 관리처에 추가한다.
3. 인증서는 Vercel이 자동으로 발급한다. 연결되면 쿠키에 `Secure`가 붙는지(https) 확인한다.

## 배포 뒤 확인

- `https://admin.bunch.kr/login`이 열리고, 탭 제목이 「BUNCH ADMIN」, 아이콘이 web과 같은지
- 로그인 없이 `https://admin.bunch.kr/api/v1/admin/me`가 401인지, 관리자 계정으로 로그인이 되는지(`API_BASE_URL`)
- 로그인 뒤 응답 쿠키 `bunch_admin_access`에 `HttpOnly`·`Secure`·`SameSite=Strict`가 있는지
- 응답 헤더 `x-vercel-id`가 `icn1`로 시작하는지
- 번치 스팟 등록에서 장소 검색이 되는지(`KAKAO_REST_API_KEY`)

## 운영 배포 뒤 후속

- 백엔드 로그인 시도 제한(429)이 IP 기준인지 확인한다. BFF를 거치면 모든 요청이 Vercel 출구 IP로 보여, IP 기준이면 관리자 전원이 함께 막힐 수 있다(그때 `x-forwarded-for` 전달 검토, 결정 기록 039).
- CSP·HSTS 헤더를 `vercel.json`에 둘지 정한다.
- 오류 수집(Sentry)은 web의 개인정보 지움 처리와 같은 기준이 필요해 이번 배포 준비에서 뺐다.

## 화면 메타데이터

`apps/admin/index.html`에 둔다. 제목은 web(「BUNCH」)과 맞춰 「BUNCH ADMIN」, 아이콘은 web과 같은 그림(`public/favicon.ico`, `public/icons/`), 검색 노출은 막는다(`noindex`). 링크 미리보기 이미지(`public/images/og.png`)는 Figma BUNCH 작업파일의 타일 슬라이드를 1200×675로 내보낸 것이다. 크롤러가 상대 주소를 읽지 못해 `og:image`는 운영 주소로 적는다.
