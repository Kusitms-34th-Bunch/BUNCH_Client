# 웹 첫 로드가 무거워 화면별 LCP가 14~17초였던 문제

- 분류: 성능
- 날짜: 2026-11-24
- 관련: 이슈 #534, PR #535, 결정 [006](../../decisions/records/006-web-sentry-error-monitoring.md)·[013](../../decisions/records/013-pretendard-self-hosting.md), `apps/web/src/app/**/layout.tsx`, `packages/design-system` `BundlePhoto`

## 증상

가짜 서버 운영 빌드의 Lighthouse(모바일, 화면당 1회)에서 주요 화면의 LCP가 14.4~17.3초였다. 화면마다 첫 전송량이 2.5~2.8MB였다.

- 모든 화면이 Pretendard 폰트 2,009KB를 미리 받았다.
- 로그인 화면이 처음 받는 JS가 621KB(gzip)였다.
- 로그인 배경 영상이 2.7MB였고, `/favicon.ico`가 404였다.

## 원인

1. 폰트에 쓰지 않는 굵기 축과 문자 범위(키릴·그리스 확장·IPA·일본 가나 등)가 모두 들어 있었다.
2. 서버 컴포넌트 layout이 feature 배럴에서 이름 하나만 가져와도, Next가 그 배럴의 클라이언트 컴포넌트를 모두 그 화면의 클라이언트 참조로 올렸다. 그래서 로그인 화면에 번치 홈 화면들까지 실렸다.
3. 쓰지 않는 Sentry 추적·디버그 코드가 번들에 남아 있었다.
4. 피드·번치 그리드 사진이 위치와 관계없이 같은 우선순위로 요청됐다.

## 해결

- 폰트: 토큰이 쓰는 굵기 400~700으로 축을 자르고 쓰지 않는 문자 범위를 뺐다. 한글 11,172자와 화면 문구에 실제로 나오는 기호(약관 원문자, `・`, `⋯`)는 남겼다. 다시 만드는 명령은 결정 013에 있다.
- layout 6곳만 배럴 대신 컴포넌트 파일을 직접 import한다. 규칙 예외는 `docs/architecture/app-structure.md`에 적었다.
- `sideEffects`는 CSS와 Sentry 초기화 파일만 부수효과로 둔다. Sentry는 `bundleSizeOptimizations`로 추적·디버그 코드를 뺀다.
- 피드는 위 3장을 바로 받고 맨 위 카드는 우선순위를 높인다. 번치 그리드는 위 12칸을 바로 받는다.
- 로그인 영상을 x264 crf26으로 다시 인코딩했다(2.7MB → 1MB, SSIM 0.984). favicon을 지정하고 `/images`·`/videos`·`/icons`에 하루 캐시와 일주일 `stale-while-revalidate`를 걸었다.

버린 대안:

- 폰트 preload 끄기: 첫 화면에서 글꼴이 바뀌어 보이지 않게 하려는 결정 013의 기준이라 유지했다. 끄는 실험은 가짜 서버(MSW 서비스 워커)가 폰트 요청을 0KB로 기록해 측정이 무효였다.
- page까지 직접 import로 바꾸기: 효과가 큰 layout부터 하고 후속으로 남겼다.

## 검증

Lighthouse(가짜 서버 운영 빌드, 모바일, 화면당 1회, 같은 조건):

| 화면    | LCP 전 → 후   | 전송량 전 → 후  |
| ------- | ------------- | --------------- |
| /intro  | 17.3s → 13.2s | 2,734 → 1,872KB |
| /invite | 14.4s → 10.5s | 2,509 → 1,772KB |
| /feed   | 16.7s → 12.2s | 2,782 → 1,907KB |
| /bunch  | 17.1s → 13.2s | 2,739 → 1,925KB |
| /my     | 16.1s → 11.7s | 2,748 → 1,880KB |

화면별로 처음 받는 JS(gzip): /login 621 → 486KB, /feed 678 → 557KB, /photos 727 → 594KB, /bunch 635 → 574KB, /my 645 → 520KB. 공통 첫 로드 JS는 223.7 → 187.9KB다(`docs/workflows/performance.md`). 권장 사항 점수는 모든 화면에서 96 → 100이다.

- 피드 위 3장 우선, 그리드 lazy 경계 회귀 테스트는 수정 전 코드에서 실패하는 것을 확인했다.
- 화면당 1회 측정이라 성능 점수는 흔들린다. 실기기·실서버의 LCP는 미측정이다.

## 재발 방지 / 후속 작업

- Frontend CI가 공통 첫 로드 JS와 모듈별 크기를 기준선과 비교해 10% 넘게 커지면 경고한다(`docs/workflows/performance.md` 「코드와 번들」).
- 다음 병목을 운영에서 찾도록 INP 이벤트에 누른 요소와 지연 구간을 함께 보낸다.
- 후속: page의 배럴 import 정리.
