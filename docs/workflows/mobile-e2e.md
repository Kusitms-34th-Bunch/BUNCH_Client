# 쉘 E2E(Maestro)

앱 쉘 핵심 흐름을 iOS 시뮬레이터에서 Maestro로 확인하는 방법이다(결정 기록 029). 개발 앱 실행은 [mobile-testing.md](mobile-testing.md)를 본다.

앱 쉘의 핵심 흐름(실행·탭 전환·탭 밖 화면·백그라운드 복귀·키보드·번치 탭 꾹 누르기와 두 번 누르기·네이티브 플로팅 버튼으로 번들 만들기 진입)은 Maestro로 iOS 시뮬레이터에서 확인한다(결정 기록 029). flow는 `apps/mobile-shell/maestro/`에 있다.

준비: Xcode·iOS 시뮬레이터, Java, [Maestro CLI](https://github.com/mobile-dev-inc/maestro/releases)(CI와 같은 2.12.1). Maestro는 저장소 의존성이 아니라 각자 설치한다.

```bash
# 터미널 1: 저장소 루트. 가짜 서버(MSW)를 켠 웹 운영 빌드를 127.0.0.1:3200에 띄움
NEXT_PUBLIC_API_MOCKING=enabled SENTRY_AUTH_TOKEN= NEXT_PUBLIC_SENTRY_DSN= yarn workspace @app/web build
NEXT_PUBLIC_API_MOCKING=enabled yarn workspace @app/web exec next start --hostname 127.0.0.1 --port 3200

# 터미널 2: apps/mobile-shell. E2E 빌드를 만들어 켜 둔 시뮬레이터에 설치하고 flow 실행
pnpm ios:sync:clean
pnpm e2e:ios:build
xcrun simctl install booted build/e2e/Build/Products/Release-iphonesimulator/Bunch.app
pnpm e2e:ios
```

- E2E 빌드는 `EXPO_PUBLIC_E2E=1`로 같은 기기의 http 웹만 열 수 있게 만든 Release 빌드다. 스토어 빌드에 쓰지 않으며, EAS production 빌드에 이 값이 있으면 `app.config.js`가 빌드를 멈춘다. EAS를 거치지 않는 Release 빌드(Xcode Archive 등)는 막지 않으므로 `.env.local`에 이 값을 남기지 않는다.
- flow는 웹이 정한 문구(탭 이름 등)로 판정해 시뮬레이터 언어와 관계없이 같은 결과를 낸다. 시스템 문구(예: 「탭 막대」)는 판정에 쓰지 않는다.
- 가짜 DB가 로그인·가입 완료 상태로 시작하고, 각 flow는 `clearState`로 저장된 상태 없이 시작한다. 알림 권한은 `launch-fresh.yaml`이 미리 허용한다(`permissions: notifications: allow`). 웹이 묻는 시스템 알림 창이 앱 화면을 덮으면 Maestro가 그 아래 요소를 찾지 못한다(2026-11-26 로컬 실행에서 번치 전환 시트 위를 덮은 것을 확인).
- `known-issue` 태그 flow는 아직 고치지 않은 문제를 재현하므로 기본 실행에서 빠진다(`config.yaml`의 `excludeTags`). 따로 돌릴 때는 파일 경로로 실행한다(태그로 고르면 `excludeTags`와 겹쳐 아무 flow도 고르지 않음). 지금은 해당 flow가 없다: 시작 직후 입력 무시(`90-startup-first-input.yaml`)를 #520에서 고쳐 기본 실행에 넣었고, CI의 별도 확인 단계도 지웠다(2026-11-23). 다시 생기면 job을 막지 않는 단계를 둔다.
- 시뮬레이터는 실기기와 입력·렌더 속도가 달라, 통과해도 실기기 확인을 대신하지 않는다.
- 시스템 탭 바의 탭은 이름이 아니라 탭 버튼의 식별자로 고른다(`id: 'tab-bunch'`, 쉘 `app/(tabs)/_layout.tsx`의 `NativeTabs.Trigger` `testID`가 iOS accessibility identifier가 됨). 탭 화면 전체가 탭 이름과 같은 접근성 이름을 가져, 이름만 쓰면 Maestro가 화면 전체를 골라 그 가운데(번치 홈 그리드 칸)를 누른다(2026-11-24 CI, 번치 탭 꾹 누르기·두 번 누르기 flow가 번들 상세로 넘어가 실패). 첫 입력 재시도도 탭은 `subflows/tap-tab-until-visible.yaml`(`TAB_ID`)로, 웹 화면 안 요소만 `tap-until-visible.yaml`(`TARGET`)로 누른다. 시스템이 붙이는 탭 바 이름(`Tab Bar`)은 시뮬레이터 언어에 따라 바뀌어 쓰지 않는다.
- iOS 26 네이티브 플로팅 버튼도 같은 이름(「번들 만들기」)의 웹 버튼과 구분하려고 식별자로 고른다(`id: 'native-floating-button'`, `src/tabs/NativeFloatingButton.tsx`의 `testID`). iOS 26 미만 시뮬레이터에는 네이티브 버튼이 없어 `08-floating-create-bundle.yaml`이 실패한다(#556).
- 웹 화면 로직(이동·캐시 반영·권한 분기)은 Playwright가 지키고, Maestro는 웹으로 재현할 수 없는 쉘 네이티브 구간만 다룬다. 같은 흐름을 두 곳에서 지키지 않는다.
- Maestro 정규식은 요소 글자 **전체**와 맞아야 한다. 웹 목록 항목처럼 접근성 이름에 상태가 붙는 요소(예: 번치 전환 시트의 「퇴근런클럽, 알림 1개」)는 뒤를 열어 둔다(`'퇴근런클럽( ?, .*)?'`, 쉼표 뒤만 열어 다른 요소와 맞지 않게). 2026-11-26 CI에서 번치 탭 꾹 누르기 flow가 이 이유로 항목을 찾지 못했다. 2026-12-01 CI에서는 같은 마크업에서 쉼표 앞에 공백이 붙은 이름(「퇴근런클럽 , 알림 1개」)이 기록돼 다시 못 찾아, 공백도 허용한다(공백이 생긴 원인은 확인 전).
- 결과 확인은 화면이 먼저 바뀌는 요소가 아니라 성공 뒤에만 나오는 신호(전환 토스트 등)로 기다린다. 번치 전환은 이름이 저장 전에 먼저 바뀌어(#568), 이름으로 반복을 끝내면 그 사이 토스트가 사라져 놓친다(2026-11-26 CI, 두 번 누르기 flow). 반복 안에서 토스트를 기다리는 상한은 30초다. 2026-12-01 CI에서 첫 토스트가 10초 넘게 늦었고, 다음 회차가 늦게 잡은 토스트를 반복 조건을 다시 보는 사이(약 1초) 놓쳐 한 번 더 눌러 되돌렸다.
- 번치 탭 두 번 누르기는 CI 시뮬레이터에서 두 누름이 400~520ms 간격으로 앱에 도착한다(2026-12-02, 시뮬레이터 로그의 탭 누름 시각 5회). Maestro는 탭에 걸린 시간을 반복 지연(`doubleTapOn` 100ms)에서 빼고 기다리므로, 이 간격은 XCTest가 탭 하나를 처리하는 시간이다. `tapOn`의 `delay: 0`으로도 줄지 않는다.
- 당시 웹 판정(300ms)을 다섯 번 모두 넘겨 iOS 시스템 탭 바의 판정을 500ms로 늘렸다. 그래도 가끔 넘으므로, 최근 번치로 가는 구간과 되돌리는 구간 모두 전환 토스트가 보일 때까지 다시 누른다.
- 말풍선으로 댓글에 들어가면 전환 뒤 입력란에 초점이 가 키보드가 올라온다. 입력란을 누르는 사이 올라온 키보드의 글자 키가 눌려 「S안녕」이 된 적이 있어(2026-12-01 CI), 입력 전에 `eraseText`로 비운다.
- CI는 시뮬레이터 한 대에서 flow를 차례로 돌린다. 두 대로 나누면(`--shard-split 2`) 러너 자원에서 두 번째 기기 부팅이 끝나지 않아 전체가 실패했다(2026-11-26, 결정 기록 029). flow는 서로 상태를 공유하지 않게 둔다.
- 처음 보이는 탭 WebView는 CI 시뮬레이터에서 그리기가 5초 넘게 걸린 기록이 있다. 화면 요소를 기다리는 상한은 10초 이상으로 둔다(입력이 무시되는 문제는 상한과 상관없이 실패로 잡힘).
- 실행 기록·스크린샷은 `~/.maestro/tests/`에 남는다. 개인정보가 없는 가짜 데이터지만 공유할 때는 필요한 화면만 고른다.
