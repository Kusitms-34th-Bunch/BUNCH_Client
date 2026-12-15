# 컴포넌트: Drawer

## 메타데이터

- 소유 경계: design-system (`admin` 구역)
- Status: 구현됨(2026-12-01 #646)
- 디자인 출처: Figma `BUNCH - 작업파일`의 `어드민` 화면 섹션(node `8273:145254`(이전 파일))에서 상세 화면마다 그린 `Drawer`(예: 회원 상세 `8273:147498`(이전 파일))와 `Scrim`(`8273:147497`(이전 파일)). `어드민 컴포넌트` 섹션에는 따로 없다. `core`에 같은 이름이 없어 접두사를 붙이지 않는다.

## 목적과 범위

### 제공하는 동작

- 목록 Row를 누르면 화면 오른쪽에 붙어 열리는 상세 패널. 회원·신고·번치 스팟 상세가 모두 쓴다(기능명세 9.2.4, 9.3.4, 9.3.8, 9.3.11, 9.4.13).
- 패널: 폭 660px, 화면 높이 전체, 흰 바탕. 위에서부터 제목줄(`AdminHeader`) · 내용(넘치면 이 영역만 스크롤) · 하단 고정 버튼 영역(선택).
- 패널 뒤 화면 전체를 덮는 Scrim.
- 패널 안 화면 바꾸기(상세 ↔ 신고 내역): 패널은 열린 채로 두고 제목줄과 내용만 바꾼다. 바뀌면 새 제목으로 초점을 옮긴다.

### 제공하지 않는 동작

- 내용 영역 안의 배치(정보 카드, 섹션 제목 등)는 화면마다 달라 앱 `features`가 그린다.
- 패널 폭 변경, 왼쪽에서 열기, 끌어서 닫기는 Figma에 없어 만들지 않는다.

## Public API

Compound 부품(`BottomSheet`와 같은 방식).

- `Drawer.Root`: `open`, `onOpenChange(open)`, `onOpenChangeComplete?`. controlled.
- `Drawer.Content`: Scrim과 패널을 Portal로 그림. 자식은 아래 부품. 선택 `finalFocus()`는 닫힌 뒤 초점을 보낼 요소를 돌려준다(연 Row가 목록 갱신으로 사라질 수 있을 때, 2026-12-02 #661). 없거나 null이면 연 요소로 되돌린다.
- `Drawer.Header`: `AdminHeader`와 같은 props(`title`, `code`, `badge`, `back`)와 필수 `close`(`{ label, onClick? }`). Scrim을 눌러도 닫히지 않아 마우스 사용자의 닫기 수단이라 필수다. `onClick`을 빼면 `onOpenChange(false)`. 제목이 패널의 접근성 이름이 된다.
- `Drawer.Body`: 스크롤 영역. 자식 배치는 호출자. 안에 누를 것이 없어도 키보드로 스크롤하게 늘 Tab 정지점(`tabIndex=0`)이고, 패널 이름과 겹쳐 두 번 읽히지 않게 따로 이름·랜드마크 역할은 두지 않는다(#672).
- `Drawer.Footer`: 하단 고정 버튼 영역. 버튼은 호출자가 core `Button`으로 넣는다.
- 호출자 소유 책임: 열림 상태, 어느 Row가 선택됐는지, 패널 안 화면 상태(상세·신고 내역), 제목·배지·버튼 문구, 내용.

## 상태와 동작

- 열기: Row를 누른 뒤 `open=true`. 첫 초점은 제목(읽는 사람이 무엇이 열렸는지 먼저 듣게).
- 닫기: 닫기(X) 버튼, Esc. 닫히면 초점은 패널을 연 Row로 돌아간다(`finalFocus`를 주면 그 요소).
- 패널 안 화면 바꾸기: 호출자가 화면마다 `Drawer.Header`에 다른 `key`를 주면 새 제목으로 초점을 옮긴다. 뒤로 가기(`back`)는 신고 내역 화면에서만 보인다.
- 긴 제목: 제목줄에서 한 줄 말줄임(`AdminHeader` 동작).
- 내용이 짧으면 하단 버튼 영역은 패널 맨 아래에 붙어 있고, 길면 내용만 스크롤된다.

## 접근성

- Base UI Dialog: 패널 `role="dialog"` + `aria-modal`, 이름은 제목. 패널 안에 초점 가두기, 닫히면 초점 복원, 뒤 화면 스크롤 잠금.
- 키보드: Esc로 닫기. Tab은 패널 안에서만 돈다.
- Scrim은 장식이라 읽히지 않는다.

## Styling과 의존성

| Figma 값                                                                   | 토큰·클래스                                                           |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| 패널 폭 660, 높이 화면 전체, `surface-primary`                             | `w-165 h-dvh bg-surface-primary`                                      |
| Scrim Figma 변수 `Overlay/overlay-scrim`                                   | `bg-overlay-scrim`                                                    |
| 제목줄 `padding-p16`(32) 좌우·`padding-p10`(20) 위아래                     | `AdminHeader` 그대로                                                  |
| 제목줄 ↔ 내용 `spacing-s12`(24), 내용 좌우 32(내용 폭 596)                 | `pt-s12 px-padding-p16`                                               |
| 내용 스크롤바: 얇게(Figma에 없음, 2026-12-01 사용자 요청)                  | `scrollbar-thin`                                                      |
| 내용 ↔ 하단 영역 `spacing-s14`(32)                                         | `pb-s14`                                                              |
| 하단 영역 위 테두리 `border-tertiary` 1px, 좌우 32·위아래 16, 버튼 사이 16 | `border-t border-border-tertiary px-padding-p16 py-padding-p8 gap-s8` |

- 허용되는 dependency: `@base-ui/react`(Dialog). Base UI 타입은 공개하지 않는다.
- Storybook state matrix: 회원 상세처럼 내용이 긴 패널(하단 버튼 있음), 하단 버튼 없는 패널, 상세 ↔ 신고 내역 바꾸기.

## 모션

- 제안: 열기 250ms 오른쪽 밖(`translateX(100%)`)에서 제자리로, 닫기 200ms 반대로. 곡선은 바텀시트와 같은 `0, 0, 0.35, 1`. Scrim은 같은 시간에 투명도 0↔1. 어드민 Figma에 모션이 없어 motion.md의 「모달·drawer 200–500ms, 300ms 이하」를 따름.
- 동작 줄이기: 이동 없이 투명도만 바뀐다.

## 확인할 항목

- Scrim 누르면 닫기 (제안): 기능명세는 X로만 닫는다. 이용 정지·신고 처리 메모를 쓰다 실수로 닫히지 않게 Scrim을 눌러도 닫지 않는 것을 기본으로 한다. Esc는 키보드 사용자를 위해 닫는다.
- 첫 초점을 제목에 두기 (제안): Figma·명세에 없음. 닫기 버튼에 두면 화면 읽기 프로그램이 「닫기」부터 읽어 무엇이 열렸는지 알기 어렵다.
- 모션 값 (제안): 위 「모션」.
- Scrim 색 (확정, 2026-12-01 사용자): Figma 변수와 같은 이름의 토큰 `overlay-scrim`을 쓴다. 지금 Figma 값은 40%(`#00000066`), 코드 토큰은 60%로 다르지만 값은 Token Studio 동기화로 맞춘다.
- 이름 (확정): `core`에 `Drawer`가 없어 접두사 없이 `Drawer`.

## 검증

- [x] 사용자 관찰 동작 test: 열면 제목 이름의 모달·첫 초점 제목, 닫기 버튼 기본·호출자 동작, Esc 닫기, Scrim 눌러도 유지(설정을 지우면 실패하는 것 확인), 패널 안 화면 바꾸면 새 제목으로 초점, 닫으면 연 요소로 초점 복원, 다시 열어도 첫 초점 제목(`Drawer.test.tsx` 8개)
- [x] 지원 variant·edge state story: `LongWithFooter`, `WithoutFooter`, `SwitchingViews`
- [x] public export 영향 확인: `gen:index`로 `admin/index.ts`에 `drawer` 추가, `check-ds-components` 통과
- [x] 실행 command와 결과(2026-12-01): `yarn workspace @app/design-system vitest run src/components/admin` 통과, `typecheck`·`lint` 종료 코드 0. Storybook 1440×900 렌더에서 패널 660·제목줄 69·내용 좌우 32(폭 596)·하단 영역 81px로 Figma와 같음, Tab은 닫기 버튼부터, Esc로 닫힘
