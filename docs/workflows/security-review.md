# Security Review

보안 리뷰는 이 저장소(App Router, TanStack Router, 공유 API 계약) 기준으로 실제 경계를 넘는 결함만 찾는다. `review-changes`가 참조하는 보조 기준이며, 별도 파이프라인이나 산출물을 두지 않는다.

## 적용 시점

- 사용자 입력을 렌더링·저장하는 코드를 추가·수정할 때
- 인증, 권한, 세션, redirect 로직을 변경할 때
- 새 API 호출, 외부 URL fetch, 서드파티 스크립트를 추가할 때
- 환경 변수, API 키, 토큰을 다루는 코드를 추가할 때
- 의존성을 추가하거나 업그레이드할 때

## 경계와 결과를 요구한다

"모범 사례 위반"만으로는 finding이 아니다. 아래 세 가지를 모두 구체적으로 답할 수 있어야 finding으로 남긴다.

- 어떤 입력·행동으로 낮은 권한의 행위자가 접근하는가.
- 어떤 통제(인증, 권한, escaping, origin 검증)를 우회하는가.
- 우회했을 때 실제로 노출·변조되는 대상(다른 사용자 데이터, 세션, 시크릿, 서버 자원)은 무엇인가.

셋 중 하나라도 구체적으로 답할 수 없으면 Suggestion 이하로 낮추거나 finding에서 제외한다.

## 확인 항목

- **XSS**: 사용자 입력이나 외부 응답을 `dangerouslySetInnerHTML`, 직접 DOM 삽입, 템플릿 문자열로 렌더링하는 경로에 escaping·sanitize가 있는가. CSP는 강제지만 Next 인라인 스크립트 때문에 `'unsafe-inline'`을 허용해 XSS를 다 막지 못하므로 escaping·sanitize가 1차 방어다. CSP 기준은 아래 「응답 보안 헤더」를 따른다.
- **인증·권한 경계**: route guard, server action, API 호출이 로그인 여부뿐 아니라 리소스 소유권·역할까지 검증하는가. 클라이언트 쪽 조건부 렌더링만으로 접근을 막고 있지 않은가. Server Action(`'use server'`)은 middleware나 상위 layout의 접근 제어를 거치지 않고 직접 호출될 수 있는 공개 endpoint다 — action 함수 내부에서 그 자체로 인증·권한을 다시 검증하는가.
- **secret 노출**: 서버 전용 값(API 키, 내부 URL, 토큰)이 client component, 브라우저 번들, 커밋된 파일로 새지 않는가. `NEXT_PUBLIC_`, `VITE_` 접두사가 실제로 공개해도 되는 값에만 붙는가.
- **IDOR**: URL·payload의 id 값을 서버가 요청자 소유인지 검증 없이 그대로 조회·수정에 쓰지 않는가.
- **외부 요청**: 사용자가 제어하는 값으로 서버가 임의 URL을 요청하지 않는가(SSRF), fetch 대상 origin이 고정·검증되는가.
- **의존성**: 새로 추가한 패키지가 유지보수되는 저장소인지, 알려진 취약점이 있는지 확인한다. `pnpm npm audit` 같은 도구 결과를 근거로 남긴다. 모든 CVE가 실제로 도달 가능한 것은 아니다 — 취약한 코드 경로가 우리 코드에서 실제로 호출되는지 확인하고, 도달 불가능하면 근거와 함께 심각도를 낮춘다.

- **저장소 변조·공급망**: `package.json`의 `scripts`, `.vscode/`, `.github/`, 설정 파일(`.oxlintrc.json(c)`·`oxlint.config.*`(하위 폴더도 중첩 설정으로 실행)·lint JS 플러그인 등)처럼 폴더를 열거나 install·dev·lint를 돌릴 때 실행되는 경로가 코드 오너 리뷰 없이 바뀌지 않는가. 이 경로는 `.github/CODEOWNERS`와 `pnpm check:suspicious`가 다룬다(`docs/workflows/ci-security.md`의 "변조 가드와 CODEOWNERS").

## Anti-pattern

- lint·프레임워크가 이미 강제하는 규칙(예: React의 기본 escaping)을 별도 finding으로 다시 보고하지 않는다.
- 실제 도달 경로가 없는 이론적 취약점("만약 이 함수가 이렇게 쓰인다면")을 확정된 finding처럼 보고하지 않는다. 확실하지 않으면 finding을 낮추고 근거와 함께 남긴다.
- 배포 설정, WAF, CDN처럼 저장소 밖에 있는 통제를 코드만 보고 있다/없다고 단정하지 않는다.

## BUNCH 고유 표면

공통 확인 항목과 별개로 이 서비스에만 있는 경계다. 가장 비싼 사고는 **승인되지 않은 번치에 다른 번치의 사진·번들·명단이 보이는 것**과 **세션·토큰이 브라우저 코드나 다른 사용자에게 새는 것**이다. `security-reviewer`(`docs/agent/roles/security-reviewer.md`)가 이 절을 기준으로 본다.

- **공개 범위·관계·역할**: 비공개 번치는 승인된 팔로워가 아니면 수치까지만, 차단 관계면 프로필·번들·명단 모두 볼 수 없다(기능명세 5.10). 역할별 권한은 `docs/specs/bunch-home.md`의 표를 따른다. API를 연결한 화면은 이 판정을 클라이언트 숨김(링크 제거, 조건부 렌더)만으로 하지 않는지, 잠긴 화면에서 목록 query를 보내지 않는지(`enabled: false`), 서버가 같은 조건으로 거절하는지 본다. API 연결 전 fixture·메모리 저장소 화면의 클라이언트 판정은 알려진 단계적 한계라 finding으로 올리지 않고, 화면 규칙과 어긋나는지만 본다.
- **BFF·인증 쿠키**: `docs/architecture/api-boundary.md`가 기준이다. 새 Route Handler가 `createAuthorizedRoute`·`createServerApi`를 거치는지, 범용 프록시(`src/app/api/[...path]`)의 경로 정규화·헤더 걸러내기·쿠키 미전달이 약해지지 않았는지, `src/proxy.ts`의 상태 변경 요청 `Sec-Fetch-Site` 검사가 우회되지 않는지(matcher 헤더 조건 포함), 토큰을 브라우저 코드가 읽거나 저장하지 않는지 본다.
- **초대 링크·코드**(`features/bunch-invite`, `features/onboarding`): 코드가 추측 가능하거나 URL·로그·Sentry로 새지 않는지, 만료·재사용 처리를 클라이언트만 믿지 않는지 본다.
- **사진 업로드**(`features/photo-box`, `features/bundle`, `shared/hooks/native/usePhotoPicker`): 파일 형식·크기를 확장자만으로 판단하지 않는지, 업로드 전후로 위치(EXIF GPS) 같은 메타데이터가 다른 번치에 공개되는 경로가 없는지 본다. 크기 제한은 백엔드(파일 6MB·요청 7MB)보다 작은 Vercel 요청 본문 한도(약 4.5MB)를 넘지 않게 둔다(업로드 4.4MB `features/photo-box/lib/photoUpload.ts`, 쉘 목표 4MiB).
- **web ↔ 네이티브 bridge**(`packages/bridge`, `apps/web/src/shared/bridge`, `apps/mobile-shell`): 메시지를 스키마(`packages/bridge/src/schema.ts`)로 검증하는지, 웹 페이지가 네이티브 권한(카메라·사진·파일)을 사용자 동작 없이 부르거나 임의 URL을 열게 하는 경로가 없는지 본다.
- **오류 수집**(`apps/web/src/shared/config/sentry.ts`): 사진·초대 코드·토큰·사용자 입력 같은 내용이 아니라 식별자만 보내는지 본다.
- **응답 보안 헤더**(`apps/web/src/shared/config/securityHeaders.mjs`): 브라우저가 새 외부 출처(스크립트·연결·이미지)에 접속하게 되면 CSP 지시문에 그 출처를 추가했는지 본다. CSP는 강제이고(2026-11-30 #626, 약 5일 Report-Only로 운영 위반 보고를 모은 뒤 전환) 출처를 빠뜨리면 그 기능이 운영에서 막힌다. 보고가 없었다고 누락이 없다고 보지 않는다(WebAssembly 허용 누락은 그 기간 보고에 없었고 E2E에서 잡혔다).
  - 위반은 계속 Sentry 보고 주소(DSN에서 계산)로 받는다. Sentry에서 `event.type:csp`로 본다. 초대 페이지는 주소에 토큰이 있어 보고 주소를 뺀다. 이 정책은 문서를 새로 받을 때 정해지므로, 초대 주소로는 화면 안 이동 없이 문서를 새로 받아 들어가게 둔다.
  - Cloudflare Web Analytics는 Cloudflare 프록시가 페이지에 스크립트를 넣는다(코드에는 없음). 기획이 방문 통계로 쓰므로 `static.cloudflareinsights.com`(스크립트)·`cloudflareinsights.com`(수집)을 허용한다. 초대 페이지에서는 주소의 토큰이 통계에 남지 않게 허용하지 않는다(`buildCsp`의 `cloudflareAnalytics: false`). 그래서 초대 페이지마다 이 스크립트가 막혀 `securitypolicyviolation`이 생기지만, 초대 페이지는 보고 주소가 없어 Sentry로 가지 않는다. 강제 CSP가 막는 것은 허용하지 않은 외부 스크립트 로드, 허용하지 않은 출처로의 fetch·XHR·WS, 운영의 eval, iframe 삽입·플러그인·base 바꿔치기, 다른 곳으로의 form 제출이다. `'unsafe-inline'`이라 끼워 넣은 인라인 스크립트·이벤트 속성은 실행되고, `img-src https:`·화면 이동으로 값을 밖으로 보내는 것도 막지 못한다.
  - 스크립트는 Next 인라인 스크립트 때문에 `'unsafe-inline'`을 쓴다. 번들 제목 함께 편집(Automerge, `features/bundle/lib/titleCrdt.ts`)이 WebAssembly를 컴파일해 `'wasm-unsafe-eval'`을 허용한다(운영에서 JS `eval`·`new Function`·문자열 `setTimeout`은 계속 막는다). 빠뜨리면 강제 CSP에서 번들 작성·수정이 멈춘다(2026-11-30 E2E로 확인). nonce를 쓰면 모든 페이지가 동적 렌더가 되므로 쓰지 않는다.
  - 사진 주소 도메인이 정해지지 않아 `img-src`는 `https:` 전체다.
  - zod는 파서 컴파일에 `new Function`을 써서 `instrumentation-client.ts`에서 끈다(`z.config({ jitless: true })`). 위반 0건은 `e2e/web/security-headers.spec.ts`가 화면 첫 진입 기준으로 확인한다. 나중에 불러오는 코드(번들 제목 함께 편집의 WebAssembly 등)는 해당 흐름 E2E가 운영 빌드로 돌며 잡는다.
- **환경 변수**: 서버 전용 값(`API_BASE_URL` 등)에 `NEXT_PUBLIC_`·`VITE_`를 붙이지 않는지 본다. 어드민의 `VITE_API_BASE_URL`·`VITE_KAKAO_JS_KEY`는 공개해도 되는 값이다(결정 기록 041). 피드백 서버 주소 `VITE_FEEDBACK_ENDPOINT`도 공개 값이다. 이 서버가 내려 주는 위젯 코드는 어드민 화면에서 실행되므로, 로더가 `WIDGET_SHA256`과 같은 번들만 실행하는지 본다(`docs/workflows/admin-feedback.md`).

## 심각도

심각도의 정본은 `docs/code-quality/review.md`의 Finding 기준이다. 보안 영역에는 아래 표로 적용한다.

| 수준       | 기준                                                                                |
| ---------- | ----------------------------------------------------------------------------------- |
| Critical   | 인증 우회, 다른 사용자 데이터·세션 접근, secret 유출처럼 즉시 악용 가능한 경계 위반 |
| Major      | 조건이 갖춰지면 악용 가능한 경계 위반(제한적 XSS, 검증 누락된 IDOR)                 |
| Minor      | 악용 난이도가 높거나 영향이 제한적인 방어 취약점                                    |
| Suggestion | 방어 심층화 제안, 확인된 경계 위반은 아님                                           |

## 참고

- 자동 검사는 `docs/workflows/ci-security.md`(gitleaks, Dependabot, 변조 가드), `docs/workflows/ci.md` 「필수 체크」(CodeQL), `docs/workflows/static-analysis.md`(SonarQube Cloud)가 정리한다. 이 리뷰는 그 도구들이 알 수 없는 이 저장소의 경계(공개 범위·관계·역할, BFF, 초대, 업로드, bridge)를 본다.
- 전역 `security-review` 스킬과 OWASP Top 10 기준은 이 문서와 함께 쓴다. 이 문서는 그 기준을 이 저장소의 실제 stack(App Router, TanStack, 공유 API 계약)에 맞게 좁힌 것이다.
- 바이너리 분석, 공급망 서명 검증처럼 이 저장소 범위를 넘는 깊은 보안 감사가 필요하면 별도 도구를 독립적으로 사용하고, 이 문서 체계로 편입하지 않는다.
