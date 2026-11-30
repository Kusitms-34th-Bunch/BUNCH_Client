# Domain Ownership

도메인은 폴더 이름을 미리 늘리는 수단이 아니라, 함께 바뀌는 제품 규칙·route·API·상태를 찾는 경계다. 도메인과 명세가 확정된 뒤에만 owner를 만들고, 추측으로 빈 domain 폴더를 만들지 않는다.

## 도메인 문서가 필요한 경우

- 하나의 제품 개념이 둘 이상의 route 또는 feature에서 같은 용어·권한·상태 규칙을 공유한다.
- 같은 API entity를 여러 화면이 다루지만 화면별 UI만으로 계약을 설명하기 어렵다.
- 역할, lifecycle, 상태 전이, URL 규칙 중 하나가 이후 구현의 제약이 된다.

한 화면의 일회성 UI, 아직 확정되지 않은 제품 아이디어, 단순 API endpoint 하나만으로는 domain 문서를 만들지 않는다. 가까운 `*.spec.md`와 API 계약 정리로 충분한지 먼저 판단한다.

## 위치와 소유

- web·admin 모두 기능 기준은 각각 `apps/web/src/features/<feature>/`, `apps/admin/src/features/<feature>/` 가까이에 둔다.
- 실제 구현과 함께 바뀌는 도메인 기준은 owner 가까운 `<domain>.md` 또는 `README.md`에 둔다.
- 두 app에 공통인 제품 개념은 각 app의 구현을 복제하지 않고, 공통 규칙이 확정된 뒤 `docs/domains/<domain>.md`로 승격한다.
- transport와 generated OpenAPI type은 `packages/api-core`가 소유할 수 있지만, 제품 행동·route·UI 정책은 domain 또는 feature에 남긴다.

## 최소 도메인 기준

도메인 문서는 `.agents/templates/domain-context.md`를 사용한다.

1. 책임과 범위 밖 항목
2. 공통 용어와 entity 식별자
3. route·접근 조건·상태 전이
4. API·query key·mutation 영향
5. feature·공용 UI 승격 기준
6. 미확정 사항과 검증 위험

문서는 구현 코드를 해설하지 않는다. 새로운 route, API, 권한, 상태 모델을 판단할 때 참조할 제약만 남긴다.

## 분리와 승격

- 같은 entity를 쓴다고 같은 domain은 아니다. 사용자 행동, 권한, 변경 이유가 다르면 feature를 분리한다.
- domain끼리 직접 서로의 내부 파일을 import하지 않는다. 공통 계약이 필요하면 상위 page/route에서 조합하거나 안정된 shared boundary를 만든다. web은 `apps/web/eslint.config.mjs`의 feature 경계 규칙(`@typescript-eslint/no-restricted-imports`)이 다른 `@/features/<이름>` import를 막는다. 기존 사용처(bundle → photo-box, bunch-home → bundle)만 예외 목록에 두고, shared로 옮기며 줄인다. 2026-11-30(#617)에 photo-box → bundle을 없애 순환을 풀었다(번들 만들기로 고른 사진 넘기기는 route가 조합, 이동 경로는 `APP_PATHS`). 두 feature가 함께 쓰는 사진함 타입·순수 계산은 `shared/lib/photos/`로 옮겼다. 남은 bundle → photo-box는 번들 사진 고르기가 사진함 화면 부품·hooks를 재사용하는 부분이다. 예외 feature는 공개 목록(`FEATURE_PUBLIC_MODULES`)에 적은 모듈만 가져올 수 있고, 목록 밖 내부 경로는 같은 규칙이 막는다(#623). 테스트(`*.test`·`testing/`)만 더 쓰는 모듈(사진함 픽스처, 번들 요청 함수)은 `FEATURE_TEST_MODULES`에 따로 둔다. 묶음 파일(배럴)은 화면 첫 JS에 사진함 전체가 딸려 올 수 있어 만들지 않았다(`app-structure.md` 배럴 주의). 목록에 모듈을 더하기보다 shared로 옮긴다. bunch-home → bundle 2곳은 「작성 중인 번들」의 삭제·최신 상태 확인이다. 번들 캐시 정리까지 묶여 있어, 그 구조를 바꿀 때 함께 정리한다. 새 예외는 추가하지 않는다. 예외 안의 import 개수도 늘지 않게 `yarn lint`의 `check:feature-exceptions`(`apps/web/scripts/check-feature-exceptions.mjs`)가 상한을 검사한다. 줄었으면 상한도 같이 낮춘다. 검사 대상은 `@/features/...` 정적 import·export이며 상대 경로(`../../<feature>`), 동적 `import()`, `vi.mock` 문자열은 잡지 않는다(지금 사용처는 없거나 예외 안).
- UI 컴포넌트는 제품 용어·API·권한을 모르게 만들어 `@app/design-system`에 두고, domain 문구·권한·데이터를 붙인 조합은 owner feature에 둔다.
- app 공용 component·hook은 같은 app에서 실제 재사용과 같은 변경 이유가 확인될 때만 올린다.
- domain을 삭제할 때 route, feature, endpoint, query key, fixture, spec, domain 문서가 같은 변경에서 제거되는지 확인한다.
