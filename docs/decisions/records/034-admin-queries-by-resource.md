# 034: 어드민 서버 상태(query)는 feature가 아니라 도메인 폴더에 둔다

- 상태: accepted
- 기록일: 2026-12-02
- 구현 상태(2026-12-02 #676 확인): 신고·정지 대상·로그인을 `apps/admin/src/api/<도메인>/`(`api.ts`·`types.ts`·`keys.ts`·`queries.ts`·`fake*.ts`)으로 옮기고, 파일 사이 import 방향을 ESLint로 검사한다.

## 배경

어드민은 처음에 web처럼 query key·`queryOptions`·mutation hook을 각 feature의 `queries/`에 두었다(#649, #661). 화면이 늘자 두 가지가 막혔다.

- 사이드바의 「접수」 건수를 보이려고 layout route(`routes/_admin.tsx`)가 신고 feature 내부 query를 직접 가져왔다.
- 신고 처리에서 이용 정지하면 회원・번치 관리 목록을, 정지를 해제하면 신고 상세의 「정지 중」 표시를 다시 받아야 한다. 그러려면 한 feature의 mutation이 다른 feature의 key를 써야 하는데, feature끼리는 import하지 않는다.

web은 화면이 기능 단위로 위에서 아래로 쌓여 feature가 자기 서버 상태를 소유하기 쉽다. 어드민은 신고·정지 대상 같은 같은 서버 데이터를 여러 메뉴가 나란히 본다. 서버 상태의 주인은 화면이 아니라 도메인이다.

## 결정

- 도메인마다 `src/api/<도메인>/` 폴더를 두고 그 안에 역할별 파일을 둔다.
  - `api.ts`: 요청 함수(React·TanStack Query와 무관). API 연결 전에는 같은 폴더의 `fake*.ts`를 다시 내보낸다.
  - `types.ts`: 요청·응답 타입과 업무 오류(서버 계약)
  - `keys.ts`: 그 도메인의 query key
  - `queries.ts`: `queryOptions`·mutation hook·무효화 범위
  - `fake*.ts`: API 연결 전 가짜 요청. 연결하면 지운다.
- 여러 도메인이 함께 쓰는 값은 `src/api/types.ts`, 가짜 요청 공통 부품은 `src/api/fake.ts`에 둔다.
- 다른 도메인 캐시를 갱신할 때는 그 도메인의 `keys.ts`를 가져다 쓴다(신고 처리 → 정지 대상, 정지 해제 → 신고 상세).
- `queries.ts`는 서버 상태만 다루고 토스트를 직접 띄우지 않는다. 실패 안내 문구는 mutation의 `meta.errorMessage`로 적고 QueryClient의 공통 처리(`src/providers/queryClient.ts`)가 띄운다. 화면 `mutate` 콜백은 화면이 사라지면 불리지 않아, 요청 중 다른 메뉴로 가면 안내가 사라지기 때문이다. 실패 뒤 화면 상태만 화면이 정한다.
- 의존은 `화면(routes·pages·features·components·hooks) → queries·keys → api·types·fake*` 한 방향이다. 화면은 `api`·`fake*`를 직접 부르지 않는다. `apps/admin/eslint.config.mjs`의 `no-restricted-imports`가 파일 이름으로 검사한다.

## 검토한 대안

- **역할 폴더로 나누기(`src/api/<리소스>.ts` + `src/queries/<리소스>.ts`, key는 `src/queries/keys.ts` 한 파일)**: #676 첫 안이었다. 계층이 폴더로 나뉘어 눈에 잘 띄고, 서로 갱신하는 key를 한 파일에서 볼 수 있다. 하지만 한 도메인을 보려면 두 폴더를 오가야 하고, 도메인을 추가·삭제할 때 흩어진 파일을 같이 챙겨야 한다. 도메인이 서너 개인 평평한 어드민에서는 한 도메인을 한 폴더에서 보는 이점이 더 커서 팀 논의로 도메인 폴더를 골랐다. 계층 분리는 파일 이름 단위 검사로 그대로 지킨다.
- **feature에 그대로 두고 key만 공용으로 빼기**: 서로 갱신은 풀리지만 layout이 feature 내부 query를 가져오는 문제가 남는다. query와 key가 다른 곳에 흩어진다.

## 영향

- feature는 화면 로직(컴포넌트, search 검증, `model.ts`)만 가진다.
- API가 나오면 도메인 폴더의 `api.ts`만 실제 요청으로 바꾸고 `fake*.ts`를 지운다. 화면과 `queries.ts`는 그대로 둔다. 가짜 데이터를 초기화하는 테스트와 다른 도메인 가짜 요청에 기대는 곳(신고 → `suspensions/fakeBunches.ts`)은 함께 고친다.
- ESLint는 파일 이름(`api`·`types`·`fake*`·`queries`·`keys`)으로 계층을 검사하고, 그 밖의 이름도 `src/api` 기본 검사(화면·디자인 시스템 금지)를 받는다.
- web의 feature `queries/` 배치(`docs/architecture/data-layer.md` 「파일 배치 (web)」)는 바꾸지 않는다. `data-layer.md`·`code-quality/review.md`의 key 위치 문장은 web 기준이고, admin은 `docs/architecture/app-structure.md` admin 절을 따른다.

## 재검토 조건

- 한 도메인 폴더의 `queries.ts`가 특정 메뉴만 쓰는 hook으로 커지면, 메뉴 전용 hook을 feature로 되돌리는 기준을 다시 정한다.
