# 컴포넌트: SearchBar

## 메타데이터

- 소유 경계: design-system (`admin` 구역)
- Status: 구현됨(2026-11-27 #595), 지우기 버튼·오류 문구·Focused 테두리 추가(2026-12-01 #649)
- 디자인 출처: Figma `BUNCH - 작업파일`의 `어드민 컴포넌트` > `SearchBar`(node `9023:67057`(이전 파일), 2026-12 갱신. 이전 node `7601:160810`).
- 이름: core `SearchField`(모바일 form 검색창, 16px 아이콘·Enter 제출)와 역할이 비슷하지만 이름이 겹치지 않고 규격(높이 48px, 20px 아이콘, 테두리)이 달라 별도로 둔다. 접두사는 붙이지 않는다.

## 목적과 범위

### 제공하는 동작

- 검색 아이콘 + 한 줄 입력 + 지우기 버튼. 상태: Default(안내 글자), Focused(테두리 진함), Filled(지우기 버튼), Error(아래 빨간 문구), Disabled.

### 제공하지 않는 동작

- 제출은 하지 않는다. 화면의 「검색」 버튼·Enter 제출은 호출자가 감싸는 form이 맡는다.
- 브라우저 기본 지우기 버튼은 숨기고 Figma 지우기 버튼을 그린다.
- 검색어를 지운 뒤 목록을 되돌리는 일은 호출자가 `onClear`에서 한다.

## Public API

- Props: `aria-label`(필수, 보이는 라벨이 없음), `onClear`(넘기면 검색어가 1자 이상일 때 지우기 버튼, 누르면 부르고 입력칸에 초점), `clearLabel`(기본 「검색어 지우기」), `error`(입력창 아래 빨간 문구, `role="alert"`, 입력창 `aria-invalid`·`aria-describedby`), native `<input>` 속성(`value`, `onChange`, `placeholder`, `disabled` 등, `type` 제외). 지우기 버튼은 controlled `value`로 판단한다. `className`은 바깥 묶음(입력창 + 오류 문구)에 적용한다.
- 호출자 소유 책임: 검색어 보관, 제출, 지우기 뒤 할 일, 오류 문구와 표시 시점, 안내 글자 문구.

## 상태와 동작

- 안내 글자 `text-disabled`, 입력 글자 `text-tertiary`, 둘 다 `body-3-semibold`.
- Focused: 테두리 `border-strong-lighter`(마우스로 눌러도).
- Filled: 오른쪽 지우기 버튼 20px 원(`overlay-hover` 바탕, `Line/Icon-S/Close` 16px).
- Error: 입력창 아래 6px 띄우고 좌우 16px 안쪽에 `caption-1-medium` `system-fail-text`. 테두리는 그대로.
- Disabled: 전체 흐림 40%, 지우기 버튼 숨김.
- 폭: 부모를 채운다(Figma 320px).

## 접근성

- Semantic element: `<input type="search">`(`searchbox` 역할). 아이콘은 장식이다.
- 포커스: Figma에 Focused 모양은 입력 커서뿐이라 바깥 상자에 `outline-border-brand` 윤곽을 더했다. 윤곽은 Tab 등 키보드로 들어왔을 때만 켜고, 마우스로 누르면 커서만 보인다(입력칸은 눌러도 `:focus-visible`이 켜져 마지막 입력 수단으로 판단).

## Styling과 의존성

| Figma 값                                                                          | 토큰·클래스                                                                                              |
| --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| 바탕 `surface-primary`, 테두리 `border-tertiary` 1px, `radius-r3`, 높이 48        | `bg-surface-primary border border-border-tertiary rounded-r3 h-12`                                       |
| 좌우 `padding-p8`(16), 위아래 `padding-p5`(10), 아이콘·글자 간격 `spacing-s5`(10) | `px-padding-p8 py-padding-p5 gap-s5`                                                                     |
| 아이콘 `Line/Icon-M/search` 20px `icon-quaternary`                                | `LineSearchMediumIcon text-icon-quaternary`                                                              |
| 글자 `Body-3-Semibold`, 안내 `text-disabled`, 입력 `text-tertiary`                | `typography-body-3-semibold text-text-tertiary placeholder:text-text-disabled`                           |
| Focused 테두리 `border-strong-lighter`                                            | `focus-within:border-border-strong-lighter`                                                              |
| 지우기 20px 원 `overlay-hover`, 아이콘 `Line/Icon-S/Close` 16px                   | `size-5 rounded-full bg-overlay-hover`, `LineCloseSmallIcon text-icon-secondary`(아이콘 색 Figma 미확인) |
| 오류 `Caption-1-Medium` `system-fail-text`, 위 6px·좌우 16px                      | `typography-caption-1-medium text-system-fail-text gap-s3 px-padding-p8`                                 |
| Disabled `opacity-disabled`                                                       | `opacity-(--semantic-opacity-disabled)`                                                                  |

- Storybook state matrix: `Default`, `Filled`, `Error`, `Disabled`.

## 확인할 항목

- 포커스 윤곽 (확정): Figma Focused는 커서만 보인다. 키보드 사용자를 위해 키보드로 들어왔을 때만 윤곽을 더했다(2026-11-27 사용자).

## 검증

- [x] 사용자 관찰 동작 test(이름, 입력, 비활성)
- [x] 지원 variant·edge state story
- [x] public export 영향 확인
- [x] 실행 command와 결과: `vitest run src/components/admin`, `eslint`, `tsc --noEmit` 통과(2026-11-27)
- [ ] 브라우저에서 Figma 기준 화면과 시각 비교
