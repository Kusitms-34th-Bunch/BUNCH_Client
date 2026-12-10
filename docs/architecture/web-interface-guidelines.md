# Web Interface Guidelines

`docs/architecture/components.md`의 접근성 기준을 보완하는 구체 체크리스트다. 화면·폼·목록처럼 사용자가 직접 조작하는 UI를 만들거나 리뷰할 때 확인한다. 라이브러리가 필요한 항목(가상화 등)은 실제로 반복되는 비용 근거가 있을 때만 도입한다.

## 포커스

- 모든 interactive element는 보이는 focus 상태가 있어야 한다. `outline: none`을 focus 대체 없이 쓰지 않는다. 프로그램으로만 초점을 받는 `tabIndex={-1}` 제목·요약 줄은 조작 요소가 아니라 예외다(아래 절).
- 클릭으로 생기는 focus ring을 피하려면 `:focus`가 아니라 `:focus-visible`을 쓴다.
- 메뉴·시트·화면 이동 때 코드로 옮긴 초점에는 iOS WebKit이 `:focus-visible` 테두리를 그리기도 한다. 그래서 마지막 입력이 터치·마우스면 `html[data-input='pointer']`(`InputModality`, 터치 기기는 시작부터)에서 테두리를 감추고, Tab·방향키·Home·End·Escape를 누르면 다시 보인다(`globals.css`, 고대비 모드는 감추지 않음). 초점 이동 자체는 VoiceOver를 위해 그대로 둔다. 화면 키보드로 글자를 쳐도 테두리는 다시 보이지 않는다. 입력 칸은 `focus-within` 테두리 색이라 영향이 없다.
- sticky header·footer·overlay가 focus된 요소를 가리지 않게 한다.

### 화면 이동 뒤 초점

화면을 옮길 때마다 초점이 문서 처음(body)으로 가면, 스크린 리더·키보드 사용자가 새 화면의 시작점을 알 수 없다. 그래서 아래처럼 정한다.

| 상황                                                              | 초점                              | 담당                                         |
| ----------------------------------------------------------------- | --------------------------------- | -------------------------------------------- |
| 다른 화면으로 이동(앞으로·뒤로 모두)                              | 새 화면의 `h1`                    | `(app)` 레이아웃의 `RouteFocus`              |
| 뒤로 가기로 스크롤 위치를 복원한 화면(`useScrollInHistory`)       | 복원된 화면에 보이는 첫 링크·버튼 | `RouteFocus`(복원 전에는 `h1`, 복원 뒤 옮김) |
| 하단 탭을 눌러 탭 루트끼리 이동(`/feed`·`/photos`·`/bunch`·`/my`) | 누른 탭에 그대로                  | `RouteFocus`가 옮기지 않음                   |
| 하단 탭 루트끼리 뒤로·앞으로 가기                                 | 새 화면의 `h1`                    | `RouteFocus`(이전 탭에 남은 초점을 옮김)     |
| 처음 페이지 로드                                                  | 브라우저 기본                     | 없음                                         |
| `(app)` 밖 화면(번들 룸)에서 돌아옴                               | 브라우저 기본                     | 레이아웃이 다시 마운트돼 첫 로드로 처리      |

- 모든 화면은 `h1`을 하나 둔다. 보이는 제목이 없으면 `sr-only` 제목을 둔다. `PageHeader`의 `title`도 `h1`이다.
- `RouteFocus`는 전환 중 나가는 화면(`data-page-leaving`)과 열린 모달 바깥(`inert`)의 제목은 건너뛴다. 저장값·서버 응답을 받은 뒤 제목을 그리는 화면은 제목이 생길 때까지 기다린다.
- 기다리는 사이 사용자나 화면이 다른 요소로 초점을 옮겼으면 제목으로 다시 가져오지 않는다.
- 탭을 눌렀는지는 이동 방향이 아니라 초점 위치로 구분한다. 초점이 탭 막대의 선택된 탭(`aria-current="page"`)에 있으면 누른 것으로 보고 그대로 둔다. 링크를 눌러도 초점을 주지 않는 브라우저(Safari)에서는 탭을 눌러도 새 화면 `h1`으로 간다.
- 위치를 복원한 화면에서 `h1`에 초점을 두면 Tab이 문서 맨 위에서 다시 시작해 복원한 위치가 사라진다. 그래서 이 기록 항목에 떠날 때 위치(`pageScroll`)가 있으면 `main` 안에서 위쪽이 보이는 첫 링크·버튼에 한 번 초점을 준다(#530). 입력란은 iOS 키보드가 올라와 고르지 않는다. 접는 헤더에 가린 위쪽 여백(`scroll-padding-top`)은 보이지 않는 것으로 본다. 코드로 준 초점이라 터치 기기에서는 키를 누르기 전까지 테두리를 감춘다(`quietFocus`).
- 초점을 받는 `h1`에는 `RouteFocus`가 `tabIndex={-1}`을 붙인다. 조작 요소가 아니라 테두리는 그리지 않는다(`globals.css`).
- 뒤로 가기 때 이전 화면에서 누른 버튼으로 초점을 돌려주지는 않는다. 필요가 확인되면 따로 정한다.
- Next.js의 route announcer도 이동 때 제목을 읽으므로 같은 제목이 두 번 읽힐 수 있다. 스크린 리더로 확인하지 않았다.

화면 이동이 아닌 경우는 화면이 직접 처리한다.

- 같은 화면에서 항목이 사라지면(삭제·해제·내보내기) 가장 가까운 요약 줄이나 제목(`tabIndex={-1}`)으로 초점을 옮긴다. 멤버 관리·차단 목록이 이 방식이다.
- 결과는 초점을 옮기지 않고 토스트(알림 영역)로 알린다.

## 폼

- input에는 의미에 맞는 `autocomplete`, `type`(`email`, `tel`, `url`, `number`), `inputmode`를 지정한다.
- `onPaste`로 붙여넣기를 막지 않는다.
- label은 `htmlFor` 또는 control을 감싸 클릭 가능하게 한다.
- 이메일·코드·사용자명 입력은 `spellCheck={false}`를 검토한다.
- checkbox·radio는 label과 control이 하나의 히트 영역을 공유하게 한다.
- 제출 버튼은 요청이 시작되기 전까지 비활성화하지 않고, 요청 중에는 spinner로 상태를 보여준다.
- 에러는 해당 필드 옆에 표시하고, 제출 시 첫 에러 필드로 focus를 옮긴다.
- placeholder는 예시 패턴을 보여주고 `…`로 끝낸다.
- 저장되지 않은 변경이 있는 상태로 이동하면 경고한다(`beforeunload` 또는 router guard).

## 타이포와 콘텐츠

- 말줄임표는 `...`이 아니라 `…`을 쓴다. "Loading…"처럼 로딩 상태도 `…`로 끝낸다.
- 숫자를 나열·비교하는 곳에는 `font-variant-numeric: tabular-nums`를 적용해 자릿수가 바뀌어도 폭이 흔들리지 않게 한다.
- heading처럼 줄바꿈 위치가 중요한 텍스트는 `text-wrap: balance` 또는 `text-pretty`를 검토한다.
- 긴 텍스트를 담는 컨테이너는 `truncate`, `line-clamp-*`, `break-words` 중 상황에 맞는 것으로 처리한다. flex 자식에서 truncate가 안 먹으면 `min-w-0`이 빠진 것인지 확인한다.
- 빈 문자열·빈 배열에 깨진 레이아웃을 그대로 렌더링하지 않고 empty state를 명시한다.

## 이미지

- `<img>`에는 `width`·`height`(또는 `next/image`의 동급 속성)를 명시해 CLS를 막는다.
- 화면 아래쪽 이미지는 `loading="lazy"`, 최초 화면의 핵심 이미지는 우선 로딩(`next/image`의 `priority` 등)을 적용한다. 자세한 기준은 `docs/workflows/performance.md`의 이미지 절을 따른다.

## 성능

- 화면에 렌더링 중 `getBoundingClientRect`, `offsetHeight`, `offsetWidth`, `scrollTop` 같은 layout read를 넣지 않는다. 필요하면 effect나 이벤트 핸들러로 분리한다.
- 50개 이상의 긴 목록은 virtualization 또는 `content-visibility: auto`를 검토한다. 외부 라이브러리는 실제로 느려지는 걸 확인한 뒤 도입한다.
- 가능하면 uncontrolled input을 우선하고, controlled가 필요하면 매 keystroke마다 수행하는 작업을 가볍게 유지한다.

## Navigation과 상태

- 필터, 탭, pagination, 펼침 상태처럼 뒤로가기·공유가 의미 있는 state는 URL(query param)에 반영하는 것을 검토한다.
- 네비게이션은 `<a>`/`Link`를 사용해 새 탭 열기, 가운데 클릭이 동작하게 한다. `onClick`만으로 페이지를 이동시키지 않는다.
- 되돌릴 수 없는 액션은 확인 모달 또는 되돌리기 가능한 시간(undo window)을 둔다. 확인 없이 즉시 실행하지 않는다.

## Touch와 인터랙션

- 터치 대상에는 `touch-action: manipulation`을 적용해 더블탭 줌 지연을 없앤다.
- 눌러서 쓰는 아이콘은 보이는 크기보다 큰 터치 영역을 가져야 한다. 크기별 값은 `docs/architecture/design-system-icons.md`의 "크기와 터치 영역"을 따르고, 화면에서 숫자를 직접 쓰지 않는다.
- 모달·drawer·시트에는 `overscroll-behavior: contain`을 적용해 배경 스크롤로 번지지 않게 한다.
- drag·swipe 같은 제스처 전용 액션에는 탭·클릭과 키보드 대안을 함께 제공한다. 제스처가 유일한 경로가 되지 않게 한다.

## Drag와 제스처

WebView 쉘(`docs/architecture/mobile-shell.md`)에서도 체감이 유지되도록, 드래그·스와이프는 아래 기준으로 구현한다.

- 이벤트는 `touch`/`mouse`를 따로 쓰지 않고 `pointer` 이벤트로 통일한다.
- 드래그 대상에는 `touch-action: none`(또는 필요한 축만 허용)을 적용해 브라우저 스크롤·줌과 경쟁하지 않게 한다.
- 이동은 `transform: translate3d`로 처리한다. 드래그 중 `top`/`left`/`width` 같은 layout 속성을 바꾸지 않는다.
- 드래그 중 위치는 ref·CSS 변수·애니메이션 프레임으로 갱신하고, 매 pointermove마다 React state를 갱신해 리렌더링하지 않는다. 드롭 시점에만 state에 반영한다.
- 스크롤 영역 안의 드래그는 스크롤과 구분되는 시작 조건(핸들, 길게 누르기 등)을 둔다.
- 화면 가장자리 스와이프는 iOS 뒤로가기 같은 시스템 제스처와 충돌하므로, 드래그 영역을 가장자리에서 띄운다.
- 드래그 대상이 되는 큰 이미지는 크기를 줄인 썸네일이나 `will-change: transform`이 필요한 요소로 한정한다. 상시 `will-change`는 메모리를 쓰므로 드래그 중에만 건다.
- 이 기준은 일반적인 웹 성능 지침이며, 실제 화면은 실기기에서 확인한 뒤 기준을 보강한다.

## WebView 주의 사항

iOS WKWebView에서 알려진 사례다. 번치 쉘(`react-native-webview`)의 실기기에서는 아직 확인하지 않았으므로, 해당 UI를 만들 때 먼저 확인할 목록으로 쓴다.

- input 글자 크기는 iOS 포커스 자동 확대 방지를 위해 16px 이상을 권장한다. 14px 디자인을 유지하는 공통 필드는 iOS WebKit에서 16px 렌더링 후 0.875배 축소하며 폭·행 높이·padding을 보정한다([모바일 쉘](mobile-shell.md)). 이 대응에 viewport 확대 제한은 쓰지 않는다. 앱 쉘은 다른 이유로 화면 전체 확대를 막는다([WebView 「화면 전체 확대·축소」](mobile-shell-webview.md)).
- iOS WebKit은 input 포커스 때 `body { overflow: hidden }`을 무시하고 document를 스크롤할 수 있다. 시트·모달이 열린 동안 배경을 고정해야 하면 `position: fixed; inset: 0`처럼 document 스크롤 경로 자체를 없앤다.
- 하단 고정 영역(bottom nav, 시트 버튼, FAB)은 `env(safe-area-inset-bottom)`을 더한다. 바 위로 튀어나온 장식까지 포함한 실제 가림 높이는 바 높이와 다르다. 화면마다 여백 매직 넘버를 두지 말고 공용 CSS 변수 하나로 둔다. 이 저장소는 `--safe-area-top`·`--safe-area-bottom`(`apps/web/src/app/globals.css`)이고 `AppFrame`이 한 번만 적용하므로, 화면에서 `env(safe-area-inset-*)`를 직접 더하지 않는다.
- 오버레이가 겹칠 때(시트 위의 확인 모달) 아래 시트의 닫기는 다음 오버레이가 표시된 뒤에 호출한다. 먼저 닫으면 두 오버레이가 동시에 사라진다.
- 롱프레스로 시작하는 제스처는 시작 컨테이너 자체에 `user-select: none`(`-webkit-user-select: none`)을 둔다. 자식에만 걸면 텍스트 선택이 먼저 잡혀 다음 탭이 무시된다.

## 다크 모드

- 다크 테마를 지원하면 `<html>`에 `color-scheme: dark`를 적용해 스크롤바·네이티브 input 색이 맞게 한다.

## i18n

- 날짜·시간은 직접 포맷하지 않고 `Intl.DateTimeFormat`을, 숫자·통화는 `Intl.NumberFormat`을 쓴다.
- 브랜드명·코드 토큰처럼 번역되면 안 되는 텍스트는 `translate="no"`로 감싼다.

## Hydration

- `value`가 있는 controlled input에는 반드시 `onChange`가 있어야 한다. 그렇지 않으면 `defaultValue`로 uncontrolled 처리한다.
- 날짜·시간처럼 서버·클라이언트에서 다르게 계산될 수 있는 값은 hydration mismatch를 확인한다. 자세한 기준은 `docs/code-quality/contracts.md`의 React 상태와 DOM 의미 절을 따른다.
- `suppressHydrationWarning`은 정말 필요한 경우(브라우저 확장이 주입하는 속성 등)에만 쓴다.

## Anti-pattern

- `transition: all` — 애니메이션할 property를 명시한다.
- `outline-none`을 focus 대체 없이 사용
- `<div>`·`<span>`에 클릭 핸들러만 붙이고 `<button>`을 쓰지 않음
- 아이콘 전용 버튼에 `aria-label` 누락
- 치수 없는 이미지, 가상화 없는 큰 배열 렌더링
- 날짜·숫자를 하드코딩된 문자열 포맷으로 직접 조립
- 명확한 이유 없는 `autoFocus`

## 참고

- 이 문서는 `docs/architecture/components.md`, `docs/agent/roles/ui-accessibility-reviewer.md`와 함께 쓴다. 겹치는 항목은 두 문서 모두 다시 쓰지 않고 한쪽만 기준으로 둔다.
