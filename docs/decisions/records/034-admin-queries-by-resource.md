# 034: 어드민 서버 상태(query)는 feature가 아니라 리소스 단위로 둔다

- 상태: accepted
- 기록일: 2026-12-02
- 구현 상태(2026-12-02 #676 확인): 신고·정지 대상·로그인 query를 `apps/admin/src/queries/`로 옮기고, 계층 import 방향을 ESLint로 검사한다.

## 배경

어드민은 처음에 web처럼 query key·`queryOptions`·mutation hook을 각 feature의 `queries/`에 두었다(#649, #661). 화면이 늘자 두 가지가 막혔다.

- 사이드바의 「접수」 건수를 보이려고 layout route(`routes/_admin.tsx`)가 신고 feature 내부 query를 직접 가져왔다.
- 신고 처리에서 이용 정지하면 회원・번치 관리 목록을, 정지를 해제하면 신고 상세의 「정지 중」 표시를 다시 받아야 한다. 그러려면 한 feature의 mutation이 다른 feature의 key를 써야 하는데, feature끼리는 import하지 않는다.

web은 화면이 기능 단위로 위에서 아래로 쌓여 feature가 자기 서버 상태를 소유하기 쉽다. 어드민은 신고·정지 대상 같은 같은 서버 데이터를 여러 메뉴가 나란히 본다. 서버 상태의 주인은 화면이 아니라 리소스다.

## 결정

- 요청 함수와 서버 타입은 `src/api/<리소스>.ts`에 둔다(그대로). React·TanStack Query와 무관하게 둔다.
- query key는 `src/queries/keys.ts` 한 파일에, `queryOptions`·mutation hook·무효화 범위는 `src/queries/<리소스>.ts`에 둔다.
- `src/queries`는 서버 상태만 다루고 토스트를 직접 띄우지 않는다. 실패 안내 문구는 mutation의 `meta.errorMessage`로 적고 QueryClient의 공통 처리(`src/providers/queryClient.ts`)가 띄운다. 화면 `mutate` 콜백은 화면이 사라지면 불리지 않아, 요청 중 다른 메뉴로 가면 안내가 사라지기 때문이다. 실패 뒤 화면 상태만 화면이 정한다.
- 의존은 `routes·pages·features·components → queries → api` 한 방향이다. `apps/admin/eslint.config.mjs`의 `no-restricted-imports`로 검사한다.

## 검토한 대안

- **feature에 그대로 두고 key만 공용으로 빼기**: 서로 갱신은 풀리지만 layout이 feature 내부 query를 가져오는 문제가 남는다. query와 key가 다른 곳에 흩어진다.
- **`src/api/<리소스>/` 폴더에 요청 함수와 query를 함께 두기**: 한 리소스를 한곳에서 볼 수 있다. 하지만 요청 계층에 React Query가 섞여, API가 나오면 요청 함수 본문만 바꾸는 지금의 장점이 흐려진다.

## 영향

- feature는 화면 로직(컴포넌트, search 검증, `model.ts`)만 가진다.
- 다른 리소스를 바꾸는 mutation은 `src/queries`에서 그 리소스 key까지 함께 무효화한다(신고 처리 → 정지 대상, 정지 해제 → 신고 상세).
- web의 feature `queries/` 배치(`docs/architecture/data-layer.md` 「파일 배치 (web)」)는 바꾸지 않는다.

## 재검토 조건

- 어드민에 특정 메뉴만 쓰는 서버 상태가 늘어 `src/queries`가 커지면, 메뉴 전용 query를 feature로 되돌리는 기준을 다시 정한다.
