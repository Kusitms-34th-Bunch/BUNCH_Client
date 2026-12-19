# Styling And Design Tokens

Tailwind CSS는 app 스타일 구현 도구이고, `@app/design-system`은 Figma에 정의된 UI 컴포넌트와 token의 경계이며, 컴포넌트는 제품 문구·route·데이터를 직접 알지 않는다. 아직 확정되지 않은 색상·타이포그래피 체계를 token package나 임의 theme 이름으로 먼저 만들지 않는다. 실제 비주얼 아이덴티티가 정해지면 `.agents/templates/design-system-identity.md`로 정리한다.

## 소유 경계

- global reset, app shell, route 전용 layout은 각 app이 소유한다.
- Figma에 컴포넌트로 정의된 UI는 사용처 수와 관계없이 `packages/design-system`에 둔다.
- 색상, spacing, typography, radius, shadow, z-index가 여러 곳에서 같은 의미로 반복되고 디자인 기준이 확정되면 design-system token으로 승격한다.
- 제품 도메인 상태, route 전용 여백, 화면 문맥의 색상·copy는 app 또는 feature에 남긴다.

## Tailwind 사용 기준

- existing utility와 token을 우선 사용한다. 임의 값은 디자인 기준에 직접 대응하거나 기존 scale로 표현할 수 없을 때만 사용한다.
- 기본 scale로 표현되는 spacing·sizing 값은 임의 값 대신 scale class를 쓴다(`size-[10px]` 대신 `size-2.5`). 같은 임의 값이 반복되면 theme·token 승격을 검토한다.
- class는 Tailwind 표준형으로 쓴다. 편집기 Tailwind 확장의 `suggestCanonicalClasses` 경고와 같은 판정을 `pnpm check:tailwind`(`packages/design-system/scripts/check-tailwind-classes.mjs`)가 web·admin·landing·design-system 소스에서 검사한다. 예: `duration-[340ms]` → `duration-340`, `max-w-[var(--x)]` → `max-w-(--x)`, `w-[343px]` → `w-85.75`.
  - 실행 위치: `pnpm lint`(CI 포함), 커밋 시 `lint-staged`(`--fix`로 자동 수정), Claude Code 저장 훅(`.claude/hooks/lint-check.mjs`).
  - 기준: 디자인 시스템 토큰을 불러온 Tailwind 4의 `canonicalizeCandidates`(`rem: 16`). `__unstable__` API라 Tailwind를 올리면 `check-tailwind-classes.test.mjs`로 판정 변화를 먼저 확인한다.
- border-radius, border-width, ring·outline 두께처럼 Figma의 고정 수치에 대응하는 값은 root font-size의 영향을 받지 않도록 `rem` 대신 `px`나 token을 쓴다.
- 조건부 class는 읽기 가능한 variant 또는 class merge utility로 구성한다. 긴 문자열 결합과 중첩 ternary를 component 안에 쌓지 않는다.
- `!important`, inline style, 하드코딩된 z-index는 외부 라이브러리 또는 동적 계산 같은 명확한 예외에서만 쓴다.
- 앱 위를 덮는 층은 z-40 하나로 맞춘다. 겹쳐 뜬 화면(사진 상세·오류), 자르기 화면, 디자인 시스템 시트·대화상자, 로딩 덮개가 여기에 해당한다. 같은 층에서는 나중에 붙는 포털이 위에 그려지므로, 그 위에서 연 창이 가려지지 않는다(#653). 업데이트 안내만 z-49·50으로 그 위에 둔다.
- overlay, dialog, toast처럼 전역 stacking 관계가 반복되면 숫자 복사가 아니라 의미 기반 token을 도입할지 검토한다.
- workspace package의 class가 app build에서 누락되지 않도록, package component를 도입할 때 Tailwind source scanning 범위를 실제 build로 확인한다.

## CSS를 어디에 쓰는지

- 기본은 Tailwind class다. 아래 둘만 CSS 파일에 쓴다.
- **CSS 모듈**(`*.module.css`, 쓰는 컴포넌트 옆): Tailwind로 쓰기 어려운 스타일을 한 컴포넌트나 한 묶음만 쓸 때. 여러 단계 `@keyframes`, `@property` 등록, `[data-pull] > main > *` 같은 구조 선택자가 해당한다. 클래스·키프레임 이름에 해시가 붙어 다른 화면과 겹치지 않고, 컴포넌트를 지우면 함께 사라진다. 클래스 이름은 접두어 없이 camelCase로 써서 `styles.logo`처럼 부른다(모듈 이름이 소유 범위). 예: `inviteRise.module.css`, `shared/components/refresh/pullRefresh.module.css`.
- **전역**(`apps/web/src/app/globals.css`): Tailwind·token import, 전역 CSS 변수, `@layer base` 규칙, 그리고 둘 이상의 feature가 쓰는 `@utility`·키프레임만. 한 화면 전용 스타일은 두지 않는다(2026-11-23, 325줄 → 80줄 정리).
- 디자인 시스템 컴포넌트의 모듈은 같은 기준으로 컴포넌트 폴더에 둔다.

## token 승격 기준

아래가 모두 맞을 때만 공통 token을 만든다.

1. 둘 이상의 화면·component가 같은 의미로 사용한다.
2. Figma 또는 합의된 디자인 기준과 직접 대응한다.
3. 값 변경 시 호출부를 각각 수정하는 비용이 크다.
4. 이름이 제품 도메인이나 한 화면의 문구에 의존하지 않는다.

## 글꼴(Pretendard)

결정 근거는 [013](../decisions/records/013-pretendard-self-hosting.md)이다. 외부 CDN 글꼴을 쓰지 않고 저장소에 둔 파일을 직접 호스팅한다.

- 앱 화면(`apps/web`의 `(app)` route group)과 404, 초대 링크 진입 페이지(아래 항목): `apps/web/src/app/fonts/pretendard.ts`가 `apps/web/src/app/fonts/BunchSansVariable.woff2`(Pretendard 1.3.9 가변 폰트를 굵기 400~700·쓰는 글자 범위로 줄인 수정본, 만드는 방법은 결정 기록 013)를 `next/font/local`로 불러오고 `(app)/layout.tsx`와 루트 `not-found.tsx`가 그 스타일을 넣어, 토큰 변수 `--primitive-font-family-pretendard`와 `body`의 `font-family`를 그 글꼴로 바꾼다. 모달·토스트가 body에 portal로 그려지므로 `:root`에 적용한다. `typography-*` 유틸리티는 바꾸지 않는다.
- 처음 오는 사용자가 보는 웹 화면(웹 초대장 등): `(app)` group 밖에 둔다. 큰 파일을 루트 layout에서 불러오지 않는 이유가 이것이다. 초대 링크 진입 페이지(`app/invite/layout.tsx`)는 지금 앱 화면과 같은 가변 글꼴(`pretendardFontStyle`)을 쓴다. Pretendard 동적 서브셋은 적용하지 않았다(2026-11-16 확인).
- iOS 쉘 시스템 탭 바 라벨: 글꼴을 지정하지 않고 시스템 기본 글꼴을 쓴다. Pretendard를 지정하면 iOS 26 Liquid Glass 탭 바가 미선택 라벨을 잘라 그린다(`docs/architecture/mobile-shell.md`, #462).
- 라이선스(SIL OFL 1.1)는 글꼴 파일 옆의 `Pretendard-LICENSE.txt`에 둔다. 버전을 올릴 때 웹 파일과 라이선스를 함께 바꾼다. admin에 같은 파일의 복사본(`apps/admin/src/assets/fonts/`)이 있어 두 위치를 함께 바꾼다(2026-11-27 #590).
- admin은 web과 같은 파일(`apps/admin/src/assets/fonts/BunchSansVariable.woff2`)을 `apps/admin/src/index.css`의 `@font-face`로 불러오고 `:root`의 `--primitive-font-family-pretendard`를 바꾼다(2026-11-27 #590). Storybook은 아직 글꼴을 연결하지 않았다(2026-11-27 확인).
- 랜딩(`apps/landing`)은 시안 글꼴이 달라 Spoqa Han Sans Neo를 쓰고, 폰 화면 속 글자만 Pretendard 수정본을 쓴다(`apps/landing/src/app/fonts/spoqaHanSansNeo.ts`, 결정 기록 [042](../decisions/records/042-landing-workspace-and-motion-stack.md)). 디자인 시스템 토큰 대신 아래 「랜딩 토큰」을 쓴다.

## Tokens Studio 변환

- 원본은 `packages/design-system/tokens/tokens.json`이며 Tokens Studio의 `design-token` 브랜치 Push 경로다. 원본의 Figma metadata와 Primitive·Semantic 세트를 유지한다.
- `pnpm tokens:build`로 같은 폴더의 `tokens.css`를 생성하고, `pnpm tokens:check`로 원본과 생성물의 동기화를 검증한다. CSS를 직접 수정하지 않는다. 원본과 생성물은 포맷(oxfmt) 대상에서 제외한다.
- 기존 `pnpm check:generated`가 `tokens:check`도 실행하므로 local verify와 CI에서 오래된 생성 CSS를 발견한다.
- 내부 CSS 변수는 `--primitive-<경로>`, `--semantic-<경로>`로 구분하며 그룹과 토큰 이름에 반복된 접두어를 제거한다. 예: `Border.border-brand` → `--semantic-border-brand`, `Bunch.color-primitive-bunch-500` → `--primitive-bunch-500`. Semantic alias는 Primitive 변수에 대한 `var(...)` 참조로 남긴다. Composite typography는 `typography-title-1-bold` 같은 `@utility`로 생성한다.
- Tailwind v4의 `@theme inline`에 색상·간격·radius·shadow·gradient를 연결한다. 예: `text-text-primary`, `bg-surface-primary`, `rounded-r1`, `gap-s1`. 실제 이름은 생성 CSS를 기준으로 확인한다.
- 소비 앱은 `@app/design-system` workspace 의존성을 선언하고 Tailwind 전역 CSS에서 `@import '@app/design-system/tokens.css';`로 사용한다. Web은 `src/app/globals.css`, admin은 `src/index.css`, Storybook은 `.storybook/storybook.css`에서 연결한다. Tailwind v4에 없는 공용 유틸리티는 `packages/design-system/src/styles/utilities.css`에 정의하고 `@import '@app/design-system/utilities.css';`로 연결한다(Storybook도 같은 파일을 import). `scrollbar-none`은 스크롤바를 그리지 않는다. 가로 스크롤 칩, 디자인 시스템의 가로 사진 목록·댓글 입력, 사진이 화면을 채우는 `PageShell` 본문(`hideScrollbar`: 메인 피드·사진함)에 쓴다. 그 밖의 `PageShell` 본문은 iOS 기본 표시기(스크롤할 때만 보임)를 보인다(#583). 누르면 나타나는 덮개의 공통 바탕(위치·처음 숨김·포인터 무시·누를 때·뗄 때 150ms `cubic-bezier(0, 0, 0.15, 1)` 전환, 누른 채 스크롤하면 끔, 동작 줄이기면 전환 없음)은 `press-overlay`이다(`motion.md` 「스크롤과 해제」). 색(`before:bg-overlay-*`)·모서리·쌓임·위치·누르는 조건(`active:before:opacity-100` 등)은 쓰는 곳이 정하고, 덮개로 누름 영역을 넓히는 곳은 `before:pointer-events-auto`를 더한다(`LocationCard`). 시간이 다른 덮개(`ChipButton` 300ms)는 옮기지 않는다. 태블릿 변형 `tablet:`(터치 + 폭·높이 744px 이상, 아이패드 세로)은 UI를 바꾸지 않고 폭만 채울 때 쓴다(#653). 웹은 이 조건에서 앱 틀 폭 제한(`--app-max-width`)을 풀고, 피드 카드 5:3·인트로·가이드·로그인 배치만 따로 맞춘다. Tailwind의 `border-border-brand`는 속성 `border-`와 색상 이름 `border-brand`의 조합이므로 유지한다.
- `sync-design-tokens.yml`은 `design-token` 브랜치의 원본 변경을 변환·검증하고 생성 CSS를 같은 브랜치에 커밋한 뒤 `develop`으로 PR한다. 기존 열린 PR은 재사용하고 CSS만 바뀐 Push는 다시 변환하지 않는다. 설정과 secret은 `docs/conventions/git.md`를 따른다.
- opacity 숫자는 Figma의 0–100 값을 퍼센트로, 길이는 px로 변환한다. 참조 누락·순환·이름 충돌·미지원 타입 및 모드는 실패로 처리한다. Figma 전용 boolean 변수와 `Font Family` 밖의 text 변수는 CSS를 만들지 않고 건너뛰며, 이를 참조하면 참조 누락으로 실패한다. `rgba(색, 투명도)`는 색이 6자리 hex나 참조이고 투명도가 참조일 때만 `color-mix`로 바꾸고, 그 밖의 rgba는 실패로 처리한다. 현재 export의 `Primitive/Mode 1`, `Semantic/Mode 1`만 지원하며 theme이나 mode가 추가되면 선택 규칙부터 확정한다. 글꼴 로드는 아래 "글꼴(Pretendard)"을 따른다.
- 글자 토큰은 이름과 값(크기·굵기·줄 높이·자간)을 Figma 텍스트 스타일과 같게 둔다. 2026-10-31에 Figma 로컬 텍스트 스타일 22개와 토큰의 이름·값이 모두 일치함을 확인했다. Figma 스타일 이름을 kebab-case로 바꿔 쓴다(`Body-3-Semibold`는 `typography-body-3-semibold`, `Body-4-SemiBold`는 `typography-body-4-semi-bold`). Figma에 스타일이 추가되면 Tokens Studio 원본도 함께 고치고, `tailwind.ts`의 typography 병합 목록과 `tailwind.test.ts`의 개수를 맞춘다.
- 다른 변수를 참조하는 Tailwind theme은 [공식 `@theme inline` 규칙](https://tailwindcss.com/docs/theme#referencing-other-variables)을 따른다.

## 랜딩 토큰

- 원본은 `apps/landing/tokens/tokens.json`이다. Figma 변수 창에서 내보낸(Export modes) JSON을 `Primitive`, `Semantic`, `Typo` 키에 그대로 넣는다. 위 Tokens Studio 변환과 `sync-design-tokens.yml`은 적용하지 않는다.
- Figma 내보내기에는 텍스트 스타일(크기·굵기·줄 높이·자간의 조합)이 없다. 조합은 Figma 텍스트 스타일을 보고 `Text Style` 키에 적는다.
- `pnpm --filter @app/landing tokens:build`로 같은 폴더의 `tokens.css`를 만든다. CSS는 직접 고치지 않는다. 둘이 어긋나면 랜딩 단위 테스트(`apps/landing/scripts/tokens.test.ts`)가 실패한다.
- 클래스 이름은 디자인 시스템과 같은 규칙이다(`bg-surface-primary`, `rounded-r11`, `px-padding-p8`, `typography-title-1-regular`). 값은 시안 px에 화면 배율을 곱하므로 간격과 모서리는 `unit-stage`·`unit-header` 안에서만 쓴다.

## 스타일 검증

- light/dark 또는 다른 theme을 지원한다면 token contract와 fallback을 명시한다. 지원하지 않는 theme은 class만 미리 만들지 않는다.
- 긴 텍스트, 좁은 viewport, disabled·error·selected 상태에서 contrast와 overflow를 확인한다.
- design-system component가 `className` 확장을 제공한다면 내부 접근성·상태 계약을 깨지 않는 범위인지 story와 consumer에서 확인한다.
