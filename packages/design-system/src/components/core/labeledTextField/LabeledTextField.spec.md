# 컴포넌트: LabeledTextField

## 메타데이터

- 소유 경계: design-system `core`(`@app/design-system`으로 import). web과 admin(로그인 입력란 등)이 함께 쓴다. 2026-12-01 #649에서 `web`에서 옮김.
- Status: 구현됨(Storybook 렌더를 Figma 높이·구조와 대조함. 색·픽셀 대조 전)
- 디자인 출처: Figma `BUNCH - 작업파일`의 `Labled_Text_Field`(node `796:4808`). Figma 이름의 오탈자(`Labled`)를 바로잡아 코드 이름은 `LabeledTextField`다. Figma `Labled_Text_Field`는 status가 `Default`·`Disabled`뿐이고 안에 든 입력창은 `TextField`의 기본 변형이다. 입력창의 `Focused`·`Filled`·`Editing`은 core `TextField`의 상태이고, 오류·글자 수는 `error`·`maxLength`로 옮겼다(아래 "상태와 동작").
- 화면설계서: 프로필 작성 화면의 "닉네임" 영역(설계서 프레임 `796:9226`(이전 파일), node `796:6955`(이전 파일)).

## 목적과 범위

### 제공하는 동작

- 부모 폭을 채우는 입력 행(Figma 기준 343px): 제목 + 필수 표시(별표 `*`, `icon-secondary` 16px) 또는 선택 표시(`Option` 「선택」) + 입력창 + 오른쪽 아래 글자 수 또는 왼쪽 아래 오류 문구.
- 입력창은 core `TextField`를 그대로 쓴다. 나머지 props는 입력창(`input`)에 전달된다.
- 글자 수: `maxLength`를 주면 오른쪽 아래에 "현재/최대"(예: `0/12`)를 보이고, 입력은 그 길이로 제한된다. controlled(`value`) 길이 또는 uncontrolled 입력의 실시간 길이를 센다.
- 지우기 버튼과 버튼 영역은 없다. Figma의 입력창이 기본 변형이라 지우기(Delete)·버튼 변형은 쓰지 않고 `onClear`·`action`도 받지 않는다.
- 오류: `error`가 있으면 입력창 아래 왼쪽에 빨간 글자로 보이고, 입력창에 `aria-invalid`가 걸린다. 문구는 `role="alert"`라 나타날 때 읽힌다. `LabeledTextArea`는 항상 둔 `role="status"`가 읽어 방식이 다르다(통일은 VoiceOver 확인 뒤 결정, #601).

### 제공하지 않는 동작

- 입력창의 native `title`(툴팁) 속성은 쓰지 않는다. `defaultValue`가 바뀌거나 form reset이 일어날 때의 글자 수 갱신과, 이모지를 한 글자로 세는 처리는 하지 않는다(글자 수는 문자열 길이).
- 설계서의 입력 규칙(최대 12자, 한글·영문·숫자만, 특수문자·Emoji·줄바꿈 금지, 공백 처리, 닉네임 중복 확인과 그 오류 문구)은 화면(feature)이 맡는다. 이 컴포넌트는 값과 오류 문구를 받아 그릴 뿐이다.
- 오류일 때 입력창 테두리 색 변화는 Figma에 없어서 만들지 않았다. 포커스가 없으면 `border-secondary`, 입력 영역에 포커스가 있으면 `border-strong` 색상을 쓴다.
- 포커스 시 기존 1px 테두리의 색상이 `border-strong`(#25282d)으로 바뀌고 안내 문구가 사라진다. core `TextField`에 적용했다.

iOS WebKit에서는 입력 텍스트를 16px로 렌더링하고 0.875배 축소해 14px 디자인을 유지한다. 폭·행 높이·padding을 보정하며 textarea 자동 높이에는 축소 비율을 반영한다. 실제 터치·커서·선택·한글 줄바꿈 검증은 별도로 필요하다.

## Public API

- Props: `label`(필수, 라벨이자 입력창 접근성 이름, `LabeledTextArea`·`TextField`와 같은 이름, #601 전에는 `title`), `option`(`required` / `optional`), `maxLength`, `showCounter`(기본 `true`, `false`면 글자 수 없이 입력만 제한), `error`(#601 전에는 `errorMessage`), `className`(전체 영역), `disabled`, `editing`, `value`·`defaultValue`·`onChange`·`id`·`name` 등 `TextField`의 나머지 props. `action`·`onClear`는 받지 않는다.
- 호출자 소유 책임: 제목·오류 문구(i18n), 입력 규칙과 검증, 값 처리.

## 상태와 동작

| Figma 상태 | 코드에서 표현                                                                                                     |
| ---------- | ----------------------------------------------------------------------------------------------------------------- |
| `Default`  | 값이 없고 포커스도 없는 입력창(placeholder)                                                                       |
| `Focused`  | 값이 없는 채로 포커스. 강한 테두리로 바뀌고 안내 문구가 사라져 캐럿만 보인다                                      |
| `Filled`   | 값이 있는 입력창                                                                                                  |
| `Editing`  | `editing` prop. 입력창 내용을 가리고 `editingContent`(앱이 넘기는 편집 중 로티)를 보인다(core `TextField`의 상태) |
| `Error`    | `error`가 있음. 왼쪽 아래 빨간 문구 + 오른쪽 아래 글자 수                                                         |
| `Disabled` | `disabled`. 제목·입력창·글자 수·오류 문구 전체가 `opacity-disabled`(40%)                                          |

- 글자 수 영역이 없으면(`maxLength`와 `error` 모두 없음) 입력창만 남는다(전체 높이 72px). 글자 수가 있으면 96px이다.
- 진행 중 안내(`helperMessage`, Figma 「사용 가능한 이름인지 확인 중이에요.」): 입력창 아래 왼쪽에 `typography-caption-1-medium text-text-quaternary`로 보이고 글자 수는 오른쪽에 그대로 있다. 오류 문구가 있으면 오류가 우선해 이 문구는 보이지 않는다. 확인이 끝나 문제가 없으면 호출하는 쪽이 값을 비워 문구를 없앤다.
- 오류 문구는 입력창 폭에서 남는 공간을 채우고 글자 수는 오른쪽에 붙어 줄어들지 않는다(Figma `gap-6`, 오류 문구 `flex-1`). 긴 오류 문구는 줄바꿈된다.
- 긴 값은 입력창에서 한 줄로 잘린다.

## 접근성

- 강제 색상 모드에서는 테두리 색 변화가 사라질 수 있어 입력 영역에 2px 시스템 색 윤곽선을 추가한다.

- Semantic element: 제목은 `<label htmlFor>`로 입력창과 연결하고, 입력창에는 `aria-label`로 제목을 준다. 필수 표시는 시각 표시이고, 필수 여부는 입력창의 `aria-required`로 전달한다.
- 진행 중 안내: 보이는 문구는 `aria-hidden`이고, 읽기는 항상 마운트된 `role="status"`(화면에는 숨김) 영역이 문구를 채우고 비우는 방식으로 맡는다(새로 끼워 넣는 영역은 낭독되지 않을 수 있어서, `FieldFooter`와 같은 방식).
- 오류: 문구는 `role="alert"`로 나타날 때 알려지고, 입력창은 `aria-invalid`와 `aria-describedby`(오류 문구·글자 수)로 연결된다. 글자 수는 입력마다 읽히지 않도록 live region을 쓰지 않는다.
- Keyboard·focus: 제목을 누르면 입력창에 포커스가 간다. `editing` 동안 입력창은 `aria-busy`이고 점은 보조 기술에 숨긴다.
- 비활성: 입력창이 native `disabled`라 포커스·입력이 막힌다. 입력창은 스스로, 제목·글자 수·오류 문구는 각 요소가 40% 투명이 되어 전체가 한 번씩만 흐려진다.

## Styling과 의존성

- Token: `gap-s3`·`gap-s2`, `typography-body-3-semibold`(제목 14/21 SemiBold), `text-text-secondary`, `typography-caption-1-medium`·`text-system-fail-text`(오류, `#f04d29`), `typography-body-4-regular`·`text-text-tertiary`(글자 수), `--semantic-opacity-disabled`. 입력창은 core `TextField`, 선택 표시는 `Option`, 필수 별표는 `typography-body-1-semi-bold text-icon-secondary`(Figma `Wanted Sans` 16/22는 저장소에 없어 Pretendard, `BundleTitle`과 같음)를 쓴다. 필수 표시는 2026-11-04 Figma에서 「필수」 글자가 별표로 바뀌었고, 2026-11-24 색상 변경으로 별표 색이 `icon-brand`에서 `icon-secondary`가 됐다.
- dependency 추가 없음.
- Storybook state matrix: `Default`, `Focused`, `Filled`, `Editing`, `ErrorState`, `Disabled`, `DisabledWithError`, `LimitWithoutCounter`, `OptionalWithoutCounter`.

## 확인할 항목

- 오류 문구 색 (확정): Figma `system/system-fail-text`(`#f04d29`)와 같은 이름의 토큰 `text-system-fail-text`를 쓴다(`develop`의 디자인 토큰 갱신으로 추가됨). 흰 배경 대비는 약 3.8:1로 4.5:1에 못 미친다(Figma 값).
- 글자 수와 입력 제한 (제안): 설계서는 최대 12자와 글자 수 실시간 갱신을 요구한다. `maxLength`를 입력 길이 제한과 글자 수 표시에 함께 쓴다. Figma `Error` 시안은 제한을 넘은 문구("입력 가능한 글자수를 초과했어요")를 보여 주는데, 입력이 제한되면 그 문구가 필요 없을 수 있다. 제한 없이 넘길 수 있게 하려면 글자 수만 받는 prop을 따로 연다.
- 안내 문구 숨김 (확정): 입력창이 포커스되면 placeholder를 숨긴다(Figma `Focused`, 사용자 확인). core `TextField`의 스타일이라 이 입력창을 쓰는 곳 모두 같다.
- 지우기 버튼 (확정, 사용자 결정): Figma 입력창이 기본 변형이라 지우기 버튼이 없다. 지우기가 필요한 화면은 core `TextField`의 지우기 변형을 직접 쓴다.
- `Editing` (확정, 사용자 확인): Figma 입력창의 `Editing`은 점 3개 애니메이션이고 디자이너가 전달한 `editing.json` 로티로 쓰기로 했다(2026-11-15 presence 개편 뒤 쓰는 곳이 없어 2026-11-24에 지움). 컴포넌트는 `editing`과 `editingContent`만 받고 켜는 시점은 화면이 정한다.
- 오류 시 입력창 모양 (제안): Figma가 테두리·배경을 바꾸지 않아 그대로 두었다. 오류를 문구 색만으로 전달하지 않도록 `aria-invalid`와 문구를 함께 쓴다.
- 이름 (확정): Figma `Labled_Text_Field`의 오탈자를 바로잡아 `LabeledTextField`로 했다.
- 접근성 이름 (제안): 입력창은 `aria-label`로 제목만("닉네임") 이름을 갖고 화면의 라벨은 "닉네임 *"(별표는 낭독에서 뺌)이라서 보이는 글자와 이름이 정확히 같지는 않다. "필수"가 이름에 들어가면 `aria-required`와 겹쳐 중복 안내되므로 지금 구조를 유지한다. 음성 제어에서 "필수"를 함께 말해야 하는지는 확인이 필요하다.
- 글자 수 읽힘 (제안): `aria-describedby`에 오류 문구와 글자 수("3/12")가 들어가 포커스할 때 숫자만 읽혀 맥락이 부족할 수 있다. 입력 중 갱신은 읽히지 않는다(live region 없음). 필요하면 접근성 전용 문구를 추가한다.
- 오류 알림 (확인): `role="alert"`는 오류 문구가 나중에 나타날 때 읽힌다. 처음부터 있는 오류는 포커스할 때 `aria-describedby`로 읽힌다. 타이핑마다 오류 문구가 바뀌면 연속으로 읽힐 수 있어 호출하는 쪽이 갱신 빈도를 관리한다.
- 비활성과 오류 (확인): Figma Disabled대로 오류 문구까지 40% 투명해진다. 비활성이면서 오류인 경우 오류 문구도 흐려진다.
- 키보드 포커스 표시 (확정): Figma `720:3803`·`796:4808`의 focused 상태를 반영한다. `border-strong` semantic 토큰이 아직 원본에 없어 같은 값인 `primitive-gray-700`(#25282d)을 사용한다. semantic 토큰 동기화 후 교체한다.

## 검증

- [x] 사용자 관찰 동작 test 작성
- [x] 지원 variant·edge state story 작성
- [x] public export 영향 확인(`yarn gen:index`로 `web` barrel에 `labeledTextField` 추가, #649에서 `core` barrel로 옮김)
- [x] 실행 command와 결과: `yarn workspace @app/design-system lint`·`typecheck`·`test`(240 통과, 기존 `icons-bundle` Windows 경로 테스트 2개 실패는 무관)·`gen:index:check`, `node turbo/workflows/check-ds-components.mjs`
- [x] Storybook 렌더 확인: Figma와 높이 일치(글자 수·오류가 있을 때 96px, 없을 때 72px), 구조·레이아웃 눈 대조. 색·픽셀 단위 대조와 실기기는 미검증
