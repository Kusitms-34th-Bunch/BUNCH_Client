# 041: 어드민은 BFF 없이 백엔드를 직접 부르고, 장소 검색은 카카오 JavaScript SDK를 쓴다

- 상태: accepted
- 기록일: 2026-12-14
- 대체: [039: 어드민은 SPA를 유지하고 Vercel 함수 BFF로 인증·API를 잇는다](./039-admin-bff-on-vercel.md)
- 구현 상태(2026-12-15 확인): 화면 코드·배포 workflow를 바꿨다. 개발 서버에서 실제 계정으로 로그인·장소 검색·로그아웃을 확인했다. 운영 백엔드는 `https://admin.bunch.kr`의 쿠키 요청만 허용한다(아래 「검증 / 후속 작업」). 운영 배포 뒤 확인은 남았다.

## 배경

039는 백엔드가 토큰을 응답 본문으로만 주고 CORS를 열지 않아 BFF를 두었다. 재검토 조건은 「백엔드가 어드민 경로에 httpOnly 쿠키·CORS를 지원하면」이었다.

백엔드가 어드민 인증을 쿠키 방식으로 바꿨다. 2026-12-14 개발 서버에서 확인한 내용이다.

- 로그인 응답 타입에서 `accessToken`이 빠지고 관리자 정보만 온다(`AdminProfileResponse`).
- `http://localhost:5173`의 쿠키를 담은 요청을 허용한다(`Access-Control-Allow-Credentials: true`).
- 허용하지 않은 출처의 요청은 403이다.

지금 BFF는 로그인 응답의 `accessToken`을 읽으므로, 바뀐 백엔드와는 로그인할 수 없다.

## 결정

- BFF(`apps/admin/server/`, `apps/admin/api/`)를 없애고 브라우저가 백엔드를 직접 부른다. 요청 도구는 `apps/admin/src/api/http.ts` 하나이고 쿠키를 담아 보낸다(`credentials: 'include'`).
- 토큰은 백엔드의 httpOnly 쿠키에만 둔다. 화면은 토큰을 읽거나 저장하지 않는다. 401 공통 처리와 `/api/v1/admin/me`로 로그인 여부를 확인하는 방식은 그대로다.
- 다른 사이트의 요청을 막는 일(CSRF)은 백엔드의 출처 검사와 쿠키 속성이 맡는다.
- 장소 검색은 카카오 지도 JavaScript SDK의 키워드 검색을 쓴다(2026-12-14 사용자 결정). SDK는 처음 검색할 때 한 번 받는다.
- 화면이 쓰는 값은 `VITE_API_BASE_URL`(백엔드 주소)과 `VITE_KAKAO_JS_KEY`(카카오 JavaScript 키)다. 둘 다 빌드할 때 화면 코드에 들어가는 공개 값이다.

## 검토한 대안

- **BFF를 그대로 두고 백엔드 쿠키를 중계**: 요청이 한 번 더 거치고 Vercel 함수의 요청 크기 제한(4.5MB)이 남는다. BFF가 맡던 쿠키 보관을 백엔드가 하므로 둘 이유가 없다.
- **장소 검색용 함수만 남김**: 로그인 쿠키가 백엔드 주소에만 저장되면 함수가 관리자인지 확인할 수 없어, 누구나 카카오 호출량을 쓸 수 있다.
- **백엔드에 장소 검색 API 요청**: 키를 숨길 수 있지만 백엔드 작업이 끝날 때까지 장소 검색을 쓸 수 없다.

## 영향

- 어드민 배포는 정적 파일만 올린다. Vercel 프로젝트의 `API_BASE_URL`·`KAKAO_REST_API_KEY`는 쓰지 않고, GitHub environment `production`의 variable 두 개로 바뀐다(`docs/workflows/admin-deployment.md`).
- 카카오 JavaScript 키는 화면 코드에서 보인다. 카카오 디벨로퍼에 등록한 도메인으로 다른 사이트의 브라우저 사용을 막지만, 출처를 꾸민 요청까지 막지는 못해 호출량이 도용될 수 있다. web과 같은 카카오 앱의 키를 쓰면 web 위치 검색까지 멈출 수 있어 어드민 전용 앱을 권한다. web은 결정 [027](./027-kakao-place-search-bff.md)대로 REST 키와 BFF를 계속 쓴다.
- 카카오 SDK(`dapi.kakao.com`과 SDK가 다시 불러오는 스크립트)가 백엔드가 쿠키 요청을 허용한 `admin.bunch.kr`에서 실행된다. SDK가 변조되면 httpOnly 토큰은 읽지 못해도 관리자 권한 요청은 보낼 수 있다. 어드민에는 CSP가 없고, 나중에 넣으면 `script-src`에 SDK가 불러오는 도메인을, `connect-src`에 백엔드 주소를 함께 허용해야 장소 검색이 깨지지 않는다.
- 로그아웃은 백엔드 요청이 성공해야 끝난다. 전에는 백엔드가 실패해도 BFF가 쿠키를 지웠지만, 이제 쿠키는 백엔드만 지울 수 있다. 실패하면 안내를 띄우고 화면에 남는다.
- 로그인 시도 제한이 IP 기준이어도 관리자마다 자기 IP로 요청해, 039에 남긴 Vercel 출구 IP 문제가 없어진다.

## 검증 / 후속 작업

- 운영 백엔드(`api.bunch.kr`)는 2026-12-15 기준 `https://admin.bunch.kr` 출처만 허용하고 쿠키를 담은 요청을 받는다(`Access-Control-Allow-Credentials: true`, 다른 출처는 403). 이 설정이 빠지면 로그인할 수 없으므로 배포 workflow가 새 버전을 올리기 전에 확인한다. 백엔드가 쿠키 방식으로 바뀌면 지금 운영 어드민은 로그인이 막히므로 바로 이어서 어드민을 배포한다.
- 운영 로그인 쿠키는 `HttpOnly; Secure; SameSite=Strict`이고 `Domain`이 없다(2026-12-15 실제 계정으로 확인). 이 기준이 바뀌면 출처 검사만 남으므로 다시 확인한다. 로컬은 `localhost`와 `dev.bunch.kr`이 서로 다른 사이트라 Vite 개발 서버가 `/api`를 전달한다(`apps/admin/vite.config.ts`). 개발 서버 쿠키를 `SameSite=None`으로 낮추지 않아도 된다.
- BFF 때문에 넣은 사진 4MB 축소는 뺐다. 백엔드가 파일 10MB·요청 31MB까지 받는다(2026-12-15 백엔드 코드 확인). 4096px를 넘는 사진만 줄인다(`apps/admin/src/lib/photo.ts`).

## 재검토 조건

- 카카오 호출량이 다른 곳에서 쓰이거나 키를 숨겨야 하면 → 백엔드 장소 검색 API를 요청한다.
- 화면에 서버 로직(조합·캐시·파일 처리)이 필요해지면 → BFF나 프레임워크 전환을 다시 비교한다.
