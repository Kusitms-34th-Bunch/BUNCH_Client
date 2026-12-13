# Turbopack 전환 뒤 공통 첫 로드 JS가 2.4배로 보였던 일

- 분류: 환경·도구
- 날짜: 2026-12-02
- 관련: 이슈 #684, PR #685, 결정 [038](../../decisions/records/038-turbopack.md), `scripts/report-web-bundle-size.mjs`, `docs/workflows/performance.md` 「코드와 번들」

## 증상

webpack에서 Turbopack으로 바꾸자 CI 번들 크기 보고의 공통 첫 로드 JS가 171.6KB에서 408.5KB로 2.4배가 됐다. 그대로 읽으면 첫 로드가 크게 나빠진 것으로 보였다.

## 원인

공통 첫 로드 JS는 client reference manifest의 `entryJSFiles`로 센다. webpack 빌드의 `entryJSFiles`는 layout이 실제로 받는 공유 청크를 다 담지 않는다. 그래서 webpack 값이 실제보다 작게 나왔다. 번들러가 바뀌면 같은 이름의 지표가 다른 것을 잰다.

## 해결

- 브라우저로 실제 첫 진입 전송량을 따로 재서 판단했다.
- 공통 첫 로드 JS 지표는 번들러끼리 비교하지 않는다는 문장을 `performance.md`와 결정 038에 남겼다.
- 모듈별 표는 webpack 전용 분석기 대신 Turbopack 전용 `next analyze`로 만든다. 두 분석기의 값도 서로 비교하지 않는다.

## 검증

같은 Mac, Node 24.18.0, `.next`를 지우고 한 번씩, 가짜 서버 Chromium 캐시 없음:

| 항목                        | webpack       | Turbopack     |
| --------------------------- | ------------- | ------------- |
| 첫 진입 JS 전송량 `/bunch`  | 629.4KB(61개) | 609.4KB(44개) |
| 첫 진입 JS 전송량 `/feed`   | 628.6KB(60개) | 601.1KB(36개) |
| 첫 진입 JS 전송량 `/my`     | 594.5KB(51개) | 545.8KB(40개) |
| 첫 진입 JS 전송량 `/photos` | 666.2KB(58개) | 638.7KB(41개) |
| 운영 빌드 시간              | 78.6~98.2초   | 26.7~31.6초   |

실제 전송량은 같거나 조금 줄었고 요청 수는 크게 줄었다.

## 재발 방지 / 후속 작업

- 머지 직후 첫 CI 비교는 develop의 webpack 기준선과 비교해 크게 다르게 나온다(경고만). develop push가 Turbopack 기준선을 새로 저장한다.
- 예전 Rspack 시험(2026-11-10)의 「공통 JS 약 3배」도 같은 지표로 잰 값이다. 번들러를 다시 비교할 때는 브라우저 전송량으로 잰다.
