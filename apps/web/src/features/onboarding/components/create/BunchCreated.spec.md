# 페이지: 번치 생성 완료(번치 만들기 완료 화면)

## 메타데이터

- Route: `/onboarding/create/complete`(`apps/web/src/app/(app)/onboarding/create/complete/page.tsx`)
- Status: UI와 폭죽(컨페티) 애니메이션 구현됨(컨페티는 2026-11 Figma 변경분, 이슈 #292). 3단계 「번치 만들기」가 서버에 만든 번치(`createdBunch`)를 읽어 이름·기본 이미지를 보이고, 카메라 버튼의 사진 변경·기본 이미지 적용이 `PUT·DELETE /bunches/{id}/profile-image`로 저장된다(이슈 #306). 폭죽은 `next build` 렌더와 이전 연출을 375×812 Chromium에서 확인했다. 실서버·실기기 검증 전
- 디자인 출처: Figma `Bunch/Create/Success-Celebration`(node `791:3260`(이전 파일), 폭죽이 나오는 시작 상태), `Bunch/Create/Success`(node `791:3345`(이전 파일), 폭죽이 끝난 최종 상태). 컨페티 모션은 Figma `Bunch/Join/Success · Square Confetti`(node `6163:189892`(이전 파일), 16개 조각의 위치·회전·뒤집힘·불투명도 키프레임)로 교체했다. 이전 연출의 `791:3260`(이전 파일) 5조각 값은 더 쓰지 않는다. 기능명세서는 1110판(2026-11-10) 2.3 기준이다.

## 목적과 범위

### 포함

- 번치가 만들어졌음을 알리는 화면: 기본 대표 이미지(`BunchAvatar`, 고른 성격의 기본 이미지)+카메라 버튼, 제목 「{번치 이름} 번치가 만들어졌어요!」, 하단 「멤버 초대하기」 카드와 「내 번치로 이동하기」 버튼.
- 진입하면 폭죽(컨페티) 16개가 4.2초 동안 한 번 재생되고 끝나면 사라진다(번치 합류 완료 화면과 같은 연출).

### 범위 외

- 번치 생성 요청(`BunchMood.spec.md`)과 멤버 초대 화면(`BunchInvite.spec.md`).

## Route와 접근

- Path·params·search: `/onboarding/create/complete`. params와 search는 없다.
- 접근 권한·guard: `(app)` layout의 `AuthGate`가 서버의 가입 상태로 막는다(`features/auth/lib/accessPolicy.ts`, 결정 기록 019). 가입을 마친 사용자만 들어오고, 비로그인은 로그인(처음이면 인트로)으로, 가입 중이면 약관·프로필로 보낸다. 입력 순서 가드도 있다. 1~3단계를 마치지 않고 열면(새로고침·URL 직접 입력) `useCreateBunchGuard`가 화면을 그리지 않고 마치지 못한 첫 단계로 `router.replace`한다. 화면은 `create/layout.tsx`의 provider 안에서 3단계가 생성 성공 때(`finish`) 남긴 `createdBunch`만 읽는다. 입력값은 그때 이미 비워져 있다.
- Layout·redirect·navigation: `(app)` group의 `AppFrame` 안에서 `PageShell`을 한 번 쓴다(헤더 없음). 이동 동작은 없다.

## 상태와 흐름

- 진입: 폭죽 조각이 솟아올랐다가 팔랑이며 떨어지고 사라진다. 끝나면 조각은 DOM에서 치운다. 화면이 먼저 사라지면 재생을 취소한다.
- 움직임 줄이기(`prefers-reduced-motion: reduce`): 폭죽을 그리지 않는다. 문구·버튼은 그대로다.
- `Element.animate`를 지원하지 않는 환경: 폭죽을 그리지 않는다.
- 「멤버 초대하기」: `/onboarding/create/invite`로 `router.push`한다(`features/bunch-invite/components/BunchInvite.spec.md`). 「내 번치로 이동하기」: 번치 탭(`/bunch`, 만든 번치가 기본 번치)으로 `router.replace`한다(기능명세 2.3.4). 카메라: 「프로필 사진 설정」 선택지를 먼저 열고, 앨범에서 고른 사진으로 현재 화면의 대표 사진을 교체한다(아래 「사진 선택」).

## 데이터 의존성

- Query·mutation: `useChangeBunchPhotoMutation`(`PUT·DELETE /bunches/{id}/profile-image`, OWNER만). 성공하면 응답으로 draft의 `createdBunch`를 바꾸고 번치 홈(`sharedKeys.bunchHomeScope`)·내 프로필을 무효화한다. 사진은 `ProfilePhotoField`의 조정 화면(정사각 JPEG 512px)을 거치고 서버 규칙(JPEG, 정사각, 1024px 이하, 5MiB 이하)을 만족한다. 저장 중에는 화면을 덮지 않고(아래 「사진 저장 중」), 실패하면 공통 토스트 「일시적인 오류가 발생했어요. 다시 시도해 주세요」와 함께 기존 이미지를 유지한다. 이름·성격·이미지 주소는 입력 중이던 임시 상태가 아니라 서버가 돌려준 `createdBunch`를 읽는다.
- 기본 이미지: 3단계에서 고른 성격의 기본 대표 이미지(`apps/web/public/images/default-bunch/type-1~4.svg`, Figma `5931:161617`·`161619`·`161622`·`161624`(108×108, 타입별 색: 보라·주황·분홍·초록), 각 약 0.4KB). 입력값은 생성 성공 때(`finish`) 비우고 서버가 돌려준 번치 `createdBunch`(성격 `characterType` 포함)만 남겨, 초대 화면에서 돌아와도 같은 이미지다. 성격이 없으면 타입 1 기본 이미지.

## UI와 접근성

- Component mapping: `BunchAvatar`(카메라 버튼 포함), `Button`(내 번치로 이동하기), `InviteMemberCard`(멤버 초대하기), 폭죽 `BunchConfetti`(이 feature 안).
- 멤버 초대 카드: 디자인 시스템 `InviteMemberCard`(Figma 새 컴포넌트 `6163:189178`, 눌러서 이동하는 버튼 카드)를 쓴다. 이전에는 라디오 선택 카드라 쓰지 않고 이 화면에 같은 모양을 직접 만들었다.
- 폭죽: 장식이라 `aria-hidden`이고 포인터 이벤트를 받지 않는다. 가로 이동·세로 이동·회전·가로 뒤집힘(`scale`)·불투명도를 `Element.animate`로 따로 재생해 transform·opacity만 쓴다(조각마다 요소 세 겹, 값은 `constants/confetti.ts`의 조각별 파라미터와 `lib/confettiKeyframes.ts`)(`docs/architecture/motion.md`).
- 제목은 `h1`이고 이름과 문구가 줄을 나눠 보인다. 카메라 버튼의 이름은 「사진 변경」이다.

| Figma          | 값                                                                         | 사용한 토큰·utility                                               |
| -------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| 본문 정렬      | 세로 가운데, 이미지와 제목 간격 24                                         | `flex-1 justify-center gap-s12`                                   |
| 제목           | Title-1 SemiBold 22/28 가운데                                              | `typography-title-1-semi-bold text-center`                        |
| 멤버 초대 카드 | 패딩 20, radius 14, 아이콘과 글 간격 16, `surface-secondary`               | `p-s10 rounded-r7 gap-s8 bg-surface-secondary`                    |
| 카드 글        | 제목 Body-1 Medium, 설명 Body-3 Regular `text-tertiary`                    | `typography-body-1-medium` / `body-4-regular`                     |
| 카드와 버튼    | 카드 좌우 16, 버튼 위 10                                                   | `px-padding-p8`, `pt-s5`                                          |
| 폭죽 조각      | 10×10 또는 12×12 정사각형 16개, 색 `#454edf` `#ffa100` `#ff6ccd` `#26e26a` | 토큰 없는 장식 색을 인라인 값으로(데이터 `constants/confetti.ts`) |

## 모션

- 컨페티 모션 기록은 `BunchJoinInvitation.spec.md`의 「모션」(온보딩 초대장·컨페티)에 있다.

## 검증

- [ ] direct URL·새로고침·뒤로 가기: `next build`에서 정적 페이지로 생성되고 `next start`에서 직접 URL 렌더·재생·종료 후 조각 제거를 확인함. 새로고침·뒤로 가기는 미검증
- [ ] 권한·redirect: `AuthGate`(`features/auth/lib/accessPolicy.ts`) 기준 화면 확인(미검증, 규칙은 `accessPolicy.test.ts`가 확인)
- [x] 관련 test: `BunchCreated.test.tsx`(제목, 이름 없음, 버튼), `BunchConfetti.test.tsx`·`confettiKeyframes.test.ts`(조각당 5개 재생과 4.2초 길이, 종료 후 제거, 취소, 움직임 줄이기)
- [x] 실행 command와 결과: `yarn workspace @app/web test`(103개)·lint·typecheck·build 통과
- [x] (이전 연출 기준, 새 연출은 앱 화면 재검증 필요) 헤드리스 Chromium(375×812): 아바타 154×158, 구름 이미지 로드, 카드와 버튼 위치, 250ms 시점 폭죽 위치, 종료 후 조각 0개, 가로 넘침 없음. Figma 정지 화면과 픽셀 비교, 실기기 프레임은 하지 못함

## 확인할 항목

- 폭죽 좌표 (확정): 모션 데이터가 Figma 375×624 틀 기준 절대 좌표라 그 틀의 가운데를 본문(아바타·제목) 가운데에 맞췄다. 아바타와 제목이 고정 크기라 폭을 키우지 않았고, (이전 5조각 연출에서 320·375·430px의 아바타 중심 기준 위치가 같음을 확인했다. 16조각 새 연출은 앱 화면에서 재확인 필요.) 폭이 320px보다 좁으면 틀이 잘릴 수 있다. 값은 `useEffect` 안에서 재생하므로 첫 프레임에 조각이 잠깐 보이지 않는다(불투명도 0에서 시작).
- 폭죽 색 (제안): Figma의 장식 색을 토큰 없이 그대로 썼다. 토큰이 생기면 교체한다.
- 모션 값 (확정): 조각 16개를 Figma `6163:189892`(이전 파일) 키프레임으로 옮겼다. 조각마다 시작·팔랑임·끝 시각, 위치, 팔랑임 횟수가 달라 조각별 파라미터(`constants/confetti.ts`)로 두고, 가로 이동·세로 이동·회전·가로 뒤집힘·불투명도의 시각과 곡선은 `lib/confettiKeyframes.ts`가 Figma 표대로 만든다(곡선은 `cubic-bezier`로 변환). 설계서의 느낌과 비교한 검수는 디자이너 확인.
- 이 화면 진입 연결 (확정): 3단계 「번치 만들기」가 생성에 성공한 뒤 `finish(createdBunch)`로 입력값을 비우고 `router.replace`로 이동한다. 생성 결과가 없으면 직접 진입으로 보고 가드가 첫 단계로 보낸다.
- 직접 진입 (확정): 만든 번치(`createdBunch`)가 없으면(새로고침·URL 직접 입력) `useCreateBunchGuard`가 화면을 그리지 않고 마치지 못한 첫 단계로 `router.replace`한다. 생성이 없었는데 「번치가 만들어졌어요!」가 보이는 거짓 성공 화면을 막는다.
- 성공 뒤 입력값 비우기 (확정): 생성 성공 때 `finish(createdBunch)`가 입력값을 비우고 서버 응답만 남긴다. 3단계는 `router.replace`로 이동해 기록에 남지 않고, 초대 화면에서 뒤로 가면 `createdBunch`가 남아 있어 같은 완료 화면으로 돌아온다. 중단 모달의 「나가기」(`reset`)와 뒤로 가서 새로 입력을 시작하는 것(입력 setter)은 이 기록을 지워 옛 번치가 새 완료 화면에 나오지 않는다. 완료 화면이 다시 mount되면 폭죽이 다시 재생된다(허용, 제안).
- 「멤버 초대하기」 카드 (미정): Figma 코드는 링크(`a`)로 그렸다. `InviteMemberCard`는 버튼이고 `onClick`에서 `router.push`로 초대 화면으로 이동한다. 링크 의미가 필요하면 렌더 방식을 props로 받게 바꾼다.
- 「내 번치로 이동하기」 (확정): 번치 홈(`/bunch`)으로 `router.replace`한다(완료 화면이 기록에 남지 않게).
- 사진 선택 (확정): 카메라 버튼은 `ProfilePhotoField`의 사진 변경 흐름(「프로필 사진 설정」 선택지 → 앨범 → 원형 조정 → 저장)을 연다(`renderPhoto`로 `BunchAvatar`를 그림). 현재 사진이 있을 때만 「기본 이미지 적용하기」가 보인다. 서버 imageUrl은 `isSafeImageUrl`을 통과한 https 주소만 쓴다.
- 사진 저장 중 (확정, #479): 화면을 덮지 않고 sr-only status로만 「번치 사진을 저장하는 중이에요」를 알린다. 저장 중에도 「내 번치로 이동하기」·「멤버 초대하기」를 누를 수 있고(기능명세 2.3.2 예외), 떠나도 저장은 이어져 끝나면 번치 홈을 다시 받는다. 실패 토스트는 공통 처리(`meta.errorMessage`)라 화면을 떠난 뒤에도 보인다.
- 사진 변경 실패·권한 문구 (1110판): 2.3.2의 업로드 실패 토스트 「일시적인 오류가 발생했어요. 다시 시도해 주세요」는 구현됐다(#306). 명세의 권한 거부 모달(「사진 접근 권한이 필요해요」 / 「앨범에서 사진을 고르려면 설정에서 사진 접근을 허용해 주세요.」, 「취소」/「설정으로 이동」, 7.2.3과 같음)은 아직 없다. 지금은 `ProfilePhotoField`가 오류 문구를 토스트로만 보인다(확인 필요).
- 프로필 이미지 용도 (1110판): 2.3.2는 여기서 정한 이미지가 번치 메인의 프로필 이미지(5.1.3)로 보인다고 정했다. 기본 이미지는 고른 분위기(성격)의 기본 이미지이고, 이전 판의 뭉치 캐릭터 구분은 없어졌다.
- 기본 이미지 (제안): `BunchAvatar`가 `<img>`를 쓰고 `src`를 문자열로 받아 `next/image` 최적화를 쓰지 않는다(`docs/workflows/performance.md`). 크기를 줄여 두었으나 필요하면 `next/image` 연동을 검토한다.
- 제목 색 (확정): Figma의 첫 줄(번치 이름)은 `#121212`(`text-primary`), 둘째 줄 「번치가 만들어졌어요!」는 `#111318`이다. `#111318`은 토큰에 없어(가장 가까운 `gray-900`은 `#121212`) 둘째 줄에 `text-[#111318]`로 그대로 썼다. 육안으로는 구분되지 않는 차이라 디자이너가 의도한 값인지 확인하고 토큰이 생기면 교체한다.
- 포커스 윤곽선 (확정, 예외): 「멤버 초대하기」 카드에 `focus-visible` 윤곽선(2px `border-brand`)이 있다(`InviteMemberCard`). Figma에는 없지만 저장소 공통 방식이고 `BunchAvatar` 카메라 버튼과 같다.
- WebView 지원 (미검증): 폭죽이 `translate`·`rotate` 개별 CSS 속성을 Web Animations API 키프레임에 쓴다. 최근 브라우저는 지원하지만 mobile-shell WebView 버전에서의 동작은 실기기로 확인하지 못했다. 미지원이면 조각이 모서리에서 불투명도만 바뀐다.
- 긴 이름·큰 글꼴 (미검증): 이름은 최대 12자지만 375px 폭의 줄바꿈·넘침과 큰 글꼴에서 하단 CTA와 본문 높이는 확인하지 못했다.
- 완료 안내 (미정): 이동한 뒤 스크린 리더가 완료를 알 수 있도록 제목으로 초점을 옮기거나 알리는 방식은 라우팅 포커스 정책과 함께 연결할 때 정한다.
