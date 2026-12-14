# 컴포넌트: Dialog

## 메타데이터

- 소유 경계: design-system
- Status: 구현됨(로컬 검증, 실기기 미검증)
- Figma: `791:11810` (SolidButton `791:11809` / TextButton `791:11808` / Profile (Side by Side) `2081:45834` / Profile (Stack) `2081:45873` / Label `3537:65744`)

## 목적과 범위

- 사용자 응답이 필요한 짧은 확인창. Base UI Alert Dialog의 모달 의미를 사용한다.
- 폼·풍부한 콘텐츠용 일반 Dialog, 바텀시트, 명령형 API, 도메인 작업은 제공하지 않는다.

## Public API

- `Dialog.Root`: `open: boolean`, `onOpenChange(open: boolean): void`, 선택 `onOpenChangeComplete(open: boolean): void`, `children`. 종료 콜백은 전환이 끝난 후 호출되므로 overlay 제거 시점에 쓴다.
- `Dialog.Content`, `Media`, `Title`, `Description`, `Footer`: 네이티브 속성·ref·className 확장. Content는 div, Media는 제목 위 56px 원형 이미지 자리 div, Title은 h2, Description은 p, Footer는 div. Content의 선택 `backdropClassName`으로 딤 전환을 조절한다. 선택 `backdropWhenNested`를 켜면 다른 대화상자(어드민 Drawer 등) 안에 포개 열어도 딤을 그린다(Base UI는 포개진 대화상자의 딤을 기본으로 그리지 않음, 2026-12-02 #661).
- `Dialog.Cancel`, `Confirm`: 기존 Button props 중 variant는 primary/secondary/tertiary/warning으로 제한하고(tertiary는 solid 전용, text에서는 secondary로 그림. 어드민 확인창은 확인이 warning일 때 취소를 tertiary 흰 바탕·테두리로 짝을 맞춤(번치 스팟 노출 중지 `8377:126554`(이전 파일), 2026-12-02 #681). web은 Figma대로 secondary 취소를 씀) `appearance?: 'solid' | 'text'`를 받는다. `size`는 받지 않고 M으로 고정한다. Cancel은 닫힘 요청, Confirm은 onClick만 호출한다.
- `ConfirmDialog`: Root props + `title`, 선택 `description`, 선택 `image`(Profile (Side by Side)), 선택 `children`(Label, 설명 아래 내용), `confirmLabel`, 선택 `cancelLabel`, `onConfirm`, `onCancel`, `appearance`, `confirmDisabled`, `backdropWhenNested`, `backdropClassName`(딤 색, 어드민은 `bg-overlay-scrim`).
- `ActionDialog`(Profile (Stack)): Root props + `title`, 선택 `description`, 선택 `image`, `actions`(`label`, `onClick`, 선택 `variant`·`disabled`), 선택 `cancelLabel`(기본 `취소`), 선택 `cancelAppearance`(기본 `text`, `solid`면 취소를 회색 채운 버튼(높이 40, 글자 `text-tertiary`)으로, 회원 탈퇴 관리자 안내 `4096:75577`(이전 파일)·`4164:88350`(이전 파일)처럼 Figma Stack에서 취소가 SolidButton인 화면. 세로로 쌓으므로 가로 나눔용 `flex-1`은 끈다), `onCancel`. 동작 버튼은 세로로 쌓고 기본 variant는 순서대로 primary·secondary·tertiary다. 동작 버튼은 onClick만 호출하고 닫지 않는다.
- controlled 전용. 실제 작업·비동기 상태·확인 후 닫기는 호출자가 소유한다. Base UI 타입은 공개하지 않는다.

## 상태와 동작

- 바깥 터치는 무시. Cancel·ESC는 실행 없이 닫힘 요청, Confirm은 자동으로 닫지 않는다.
- Solid: 취소 왼쪽, 확인 오른쪽 동일 폭. compound로 조립할 때도 solid `Dialog.Cancel`·`Dialog.Confirm`은 기본으로 Footer 폭을 나눠 가진다(`min-w-0 flex-1`). Text: 오른쪽 정렬. 취소 문구가 없으면 확인 하나.
- 긴 제목·설명은 단어 단위로 줄바꿈하고(`break-keep`, 한 단어가 폭보다 길면 `wrap-break-word`(`overflow-wrap: break-word`)로 끊는다. `break-words`는 tailwind-merge가 `break-keep`을 지워 쓰지 않는다. Figma가 "피드로 / 이동해요."처럼 단어 사이에서 끊는다) 작은 viewport에서 본문을 스크롤한다. 버튼은 축소하지 않는다.
- 진입·닫힘 모션은 기본으로 들어 있다(공통 모달 모션). 패널은 scale 1.3→1·opacity 0→1 200ms `cubic-bezier(0.03,0.4,0.1,1)`, 딤은 100ms `cubic-bezier(0,0,0.15,1)`, 닫힘은 둘 다 100ms `cubic-bezier(0.35,0,1,1)` 페이드 아웃이다. 동작 줄이기에서는 즉시 처리한다. 호출자는 Content `className`과 `backdropClassName`으로 덮어쓸 수 있다. CSS 전환이 끝나면 Base UI의 `onOpenChangeComplete`를 통해 제거 시점을 알린다. 비동기 확인 중 중복 실행은 confirmDisabled로 막는다.

## 접근성

- role=alertdialog, aria-modal, 제목·설명 자동 연결. Title 필수.
- 최초 초점은 취소 버튼, 없으면 확인 버튼. 키보드 초점 가두기·닫힌 뒤 이전 요소로 복원은 Base UI 담당.
- ESC는 외장 키보드용. Android 네이티브 뒤로가기 연동은 제공하지 않는다.
- 안전한 첫 초점은 우리 정책이며 Apple의 default action 지정과 구분한다.
- 열린 모달의 Toast는 시각적 표시·마우스 액션·접근성 트리 노출을 확인했지만 Tab으로 액션에 도달하지 못한다. 액션 Toast는 닫힌 뒤 사용하고 모달 안의 오류·필수 안내는 본문에 둔다. VoiceOver 낭독은 미검증.

## Styling과 의존성

- @base-ui/react 1.9.0, 기존 Button·TextButton·cn 사용.
- 폭 311px / 최대 320px, 최대 높이 640px은 Figma 기하 값. 작은 화면은 viewport 여백 안으로 제한.
- radius-r9, padding-p11(22), padding-p10(20), padding-p8(16), spacing-s4(8).
- 버튼은 SolidButton·TextButton 모두 `size="md"`(높이 40, 좌우 16). Figma Dialog(`791:11810`)의 네 변형이 2026-12-14에 L에서 M으로 바뀌었다. TextButton은 `secondary`·`warning`만 있어 `primary`·`tertiary`를 넘기면 `secondary`로 그린다.
  - 40px는 흔히 권장하는 터치 영역 44px보다 작지만 Figma 확정값이라 따른다. 버튼 사이는 가로·세로 모두 8px다. 터치 영역 정책은 `Button.spec.md`의 「터치 영역 (미정)」을 따른다.
- typography-heading-1-semibold / typography-body-1-regular, text-primary / text-tertiary.
- Floated 미수출 토큰은 같은 흰색 surface-primary로 대체. 배경 딤은 Figma(`791:11665`(이전 파일)의 딤 레이어)대로 overlay-dim-subtle(검정 10%).
- Profile 변형: 이미지 위 16(`mt-padding-p8`), 이미지·제목·설명 사이 6(`pt-s3`·`mt-s3`). Side by Side는 내용 좌우 19. Stack은 위 22·아래 16·좌우 22(내용 폭 267, 2026-11-02 위 여백 16→22), 내용·버튼 사이 24(`mt-s12`), 버튼 사이 8.
- Label 변형: `ConfirmDialog`의 `children`(설명 아래 내용 자리)에 번치 줄 목록을 넣는다. 내용이 있으면 제목·설명 사이 18(`mt-s9`), 설명·내용 사이 16(`mt-s6` 12 + 초점 테두리 여백 `py-1` 4), 좌우 22. 목록 의미와 줄 사이 6은 호출자가 정한다(Story는 web `BunchLabel`의 `InConfirmDialog`, core가 web을 import하지 않게).
  - 지원 조합은 제목·설명·내용(Label)이다. 이미지와 내용을 함께 쓰거나 설명 없이 내용만 쓰는 모습은 Figma에 없다.
  - 내용이 길면 내용만 스크롤하고 버튼은 늘 보인다. 첫 초점이 「취소」라 내용은 열릴 때 읽히지 않으므로, 목록에는 `aria-label`로 이름을 붙이고 설명 문구가 목록을 가리키게 쓴다.
- Stack 이미지: Figma(`2081:45873`, 2026-11-02 확인)는 이미지를 내용 맨 위에 두고 이미지·제목 사이 6(`pt-s3`)이다. 예전 72 상자 안 위아래 8 여백은 없어졌다.
- Story: Solid, Text, 확인 하나, 긴 글, 상호작용·Toast 공존, ProfileSideBySide, ProfileStack.

## 확인할 항목

- 확정: 외부 터치 무시, ESC 취소, 첫 초점, controlled 확인 동작은 2026-10-17 대화 합의.
- 제안: Floated 대체는 기존 토큰 사용. 딤은 처음 overlay-scrim(60%)이었다가 3단계 화면의 Figma(`overlay-dim-subtle`)에 맞춰 바꿨다.
- 미정: iOS 실기기 VoiceOver·WebView 스크롤/초점과 Android 뒤로가기는 별도 검증.
- 제안: Figma 설명란은 Profile 두 변형 모두 `ConfirmDialog`다. Stack은 확인·취소 한 쌍이 아니라 여러 동작 중 하나를 고르는 창이라 `ActionDialog`로 나눴다. 응답을 요구하는 `alertdialog` 의미와 첫 초점 「취소」는 ConfirmDialog와 같다.
- 확인: Side by Side 좌우 19(`mx-4.75`·`px-4.75`)는 Figma가 내용 폭을 273으로 고정해 생긴 값이다. 토큰이 아니고 다른 변형은 22(`padding-p11`)라, 의도인지 디자이너에게 확인한다.

## 사용 예

```tsx
<ConfirmDialog
  open={open}
  onOpenChange={setOpen}
  title="새 번들을 적용할까요?"
  description="현재 선택한 사진이 초기화됩니다."
  cancelLabel="취소"
  confirmLabel="적용"
  onConfirm={() => {
    applyBundle();
    setOpen(false);
    toast('적용했어요.');
  }}
/>
```

비동기 작업은 호출자가 대기 상태를 `confirmDisabled`에 전달하고 성공 시 닫는다. 오류는 Dialog 본문에 표시한다. 상세 이유는 `docs/decisions/records/009-confirm-dialog-base-ui.md`를 참조한다.

## 검증

- [x] Dialog 동작 test 7개: 접근성 연결, 취소·ESC, 복원, 외부 터치, controlled 확인, 단일 Text/disabled, compound 속성 전달
- [x] Solid/Text/단일 버튼/긴 글/Playground/ToastWhileOpen story
- [x] 생성기로 public export 갱신
- [x] Next 16.2.10 webpack: ConfirmDialog를 import한 임시 client route production build 통과. 임시 route는 제거함. Sentry 업로드 비활성화.
- [x] Storybook 10.5.2 production build 통과
- [ ] Chromium 1280×577 재측정(버튼 M): 이전 버튼 L 기준 두 기본 형태 모두 311×164px, 제목 20px·설명 16px. 취소/단일 확인 초점, Tab 순환, ESC 닫기·호출 버튼 복원 확인
- [ ] 320×480 iframe 긴 글 재측정(버튼 M): 이전 버튼 L 기준 창 288×448px, scrollHeight 862px, 가로 넘침 없음, 버튼 높이 48px
- [x] 열린 모달 Toast 공존의 제한 확인(위 접근성 항목)
- [x] DS 전체 test 179개·lint·typecheck, boundaries·agent docs 검사 통과
- [x] 아이콘·barrel 생성물 일치, Dialog 필수 파일 구조 확인
- 전체 `check:generated`는 기존 ignored `src/components/.omc` 런타임 폴더를 컴포넌트로 판단해 실패. 해당 폴더와 검사기는 이번 작업에서 수정하지 않음.
- 번들 단독 측정(앱 실제 증가량 아님): 로컬 macOS/Node 26.10.0/Yarn 4.17.1, Vite 8.1.5 production ES library, React·ReactDOM 외부 처리, AlertDialog 전체 부품 export. 빈 모듈 105 bytes / gzip 112 bytes, AlertDialog 111,223 bytes / gzip 28,741 bytes. CSS·앱 공유 chunk 중복 제거는 측정에서 제외. 성능 개선 효과는 미측정.
