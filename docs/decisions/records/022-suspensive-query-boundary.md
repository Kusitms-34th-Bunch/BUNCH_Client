# 022: 데이터 없이 그릴 수 없는 화면의 받는 중·실패는 Suspensive 경계로 모은다

- 상태: accepted
- 기록일: 2026-11-15
- 구현 상태(2026-11-29 확인): 적용 대상 이전 완료(#373, #613). `apps/web/src/shared/components/boundary/QueryBoundary.tsx`, 적용 화면은 팔로우 요청, 콕한 장소, 알림 목록(`features/bunch-home/components/notifications/BunchNotifications.tsx`).
  - #613에서 화면 전체 받는 중·실패를 직접 그리는 나머지 화면을 「Query 모드 선택」 기준으로 다시 봤다. 중첩 경계(`shouldCatch`로 응답 코드별 fallback), 탭 전환의 `startTransition`, 영역 단위 경계까지 대입해 다른 번치·팔로워·팔로잉·피드·번들 상세·멤버 프로필의 이전 설계를 따로 검토했고, 아래 이유로 `useQuery`에 남겼다. 공통 원인은 경계가 받은 값이 없을 때의 첫 받기 실패만 받는다는 점이다. 기준은 `data-layer.md` 「Query 모드 선택」에 「쓰지 않는 경우」(라이브러리 동작)와 「따져 볼 경우」(우리가 정한 요구)로 나눠 옮겼다. 따져 볼 경우만 남은 화면(번들 상세 등)은 기능을 바꿀 때 다시 본다.
  - 멤버 관리·차단 목록·내 번치 팔로워·팔로잉: 실패한 관리 작업 뒤 목록을 직접 다시 받아 결과로 화면을 나누거나(`refreshFailed`), 명의 확인(`useViewerStale`)이 query 상태를 직접 읽는다.
  - 다른 번치(홈·멤버·팔로워·팔로잉)·번들 상세·멤버 프로필·공개 범위: 응답 코드별 안내(차단·삭제·볼 수 없음)가 있고, 받아 둔 값이 있어도 다시 받기가 403·404면 화면을 바꾼다. 경계로 옮기면 같은 규칙을 화면 안에 한 번 더 써야 한다. 차단 확인(`useBlockRelation`)은 실패해도 볼 수 있음으로 두고 끝 쪽까지 이어 받는다.
  - 사진함과 이를 쓰는 번들 화면: 주기적으로 다시 받고 마지막 쪽까지 직접 받는다.
  - 번들 초안·수정·추천: 여러 상태를 합친 hook이고 실패하면 이동한다. 관리자 위임(탈퇴)도 실패하면 이전 화면으로 돌아간다.
  - 피드·초대: 화면 일부만 받는 중·실패를 보이고, 다시 시도하는 동안 버튼을 유지한다. 피드 첫 쪽은 저장 캐시라 suspend하면 저장본이 먼저 보이지 않는다.
  - 팔로워·팔로잉 탭: 탭은 화면 상태라 바꿔도 query key가 그대로여서 `startTransition`을 걸 곳이 없다. 두 목록과 요청 수를 동시에 받고 탭마다 실패를 따로 보인다.
  - 번치 홈·프로필 편집·메뉴: 저장된 캐시, 들어올 때마다 다시 받기(`isFetchedAfterMount`), 처리 중 key가 바뀐다.
  - 로그인 확인(`AuthGate`): 401을 `null` 값으로 받는다.
  - 그 밖의 `PageLoading`은 조회가 아니라 mutation·이동 대기 덮개다.

## 배경과 결정

전체 화면 받는 중(`PageLoading`)을 직접 그리는 곳이 38곳, 실패하면 직접 `refetch`하는 다시 시도가 20곳이었다. 화면마다 `isPending`·`isError && !data`·어느 query를 다시 받을지를 반복했다.

데이터 없이는 화면을 그릴 수 없는 화면은 `useSuspenseQuery`로 읽고, 받는 중·실패·다시 시도는 앱 공용 `QueryBoundary` 하나가 맡는다. 경계는 `@suspensive/react`의 `ErrorBoundary`와 `Suspense`로 만든다.

- 서버 렌더에서는 받는 중만 그린다(`Suspense clientOnly`). 이 화면들은 서버에서도 그려지는 클라이언트 컴포넌트라, 그대로 두면 브라우저 전용 BFF 요청을 서버 렌더 중에 보낸다.
- 다시 시도는 `ErrorBoundary`의 `reset`과 TanStack Query의 `QueryErrorResetBoundary`로 실패한 query만 다시 받는다.
- 실패는 데이터가 없을 때만 경계로 간다(TanStack Query v5 `useSuspenseQuery` 기본값). 이미 받은 데이터가 있으면 다시 받기가 실패해도 보던 내용을 유지한다.
- 경계는 API 오류(`ApiError`, 네트워크·계약 위반 포함)만 잡는다(`shouldCatch`). 렌더 버그는 위로 올려 `global-error`의 오류 수집까지 가게 한다.
- 다시 시도 표시는 경계마다 `QueryErrorResetBoundary`로 좁힌다. 다시 시도하면 실패 화면이 받는 중으로 바뀌어 버튼이 사라지므로, 초점은 경계를 감싼 영역(`tabIndex=-1`)에 둔다.
- 받는 중 안내는 경계 안의 늘 있는 상태 영역(`role="status"`)에 받는 중인 동안만 글자를 넣어 읽힌다(새로 끼워 넣은 live region은 읽히지 않는 경우가 많음).
- 앞 결과에 기대는 query(내 정보 → 번치 → 목록)는 컴포넌트를 나눠 차례로 읽는다. 원래 차례로 받던 화면만 옮겨 새 대기를 만들지 않는다.

## 대안과 재검토 조건

- `useQuery` 유지(화면마다 분기): 실행 조건(`skipToken`·`enabled`)이 있거나, 화면 일부만 받는 중을 보이거나, 다시 받기 실패 뒤에도 내용을 유지해야 하는 곳은 그대로 쓴다(`docs/architecture/data-layer.md` 「Query 모드 선택」).
- React 기본 `Suspense`와 직접 만든 오류 경계: 서버 렌더 제외(`clientOnly`)와 `reset`을 직접 만들어야 한다.
- `@suspensive/react-query`: 기본 패키지는 설치 스크립트로 TanStack Query v4·v5용을 고르는데, 이 저장소는 build script를 꺼 두어 v4용(`@suspensive/react-query-4`)이 붙는다(2026-11-15 확인). `<SuspenseQuery>` 같은 컴포넌트가 필요해지면 v5 전용 `@suspensive/react-query-5`를 직접 쓴다. 지금은 `useSuspenseQuery`를 TanStack Query에서 쓰므로 넣지 않았다.
- 경계 실패 안내의 초점·낭독 처리가 화면마다 달라 공용 경계로 맞추기 어려워지거나, Suspensive가 React·Next 새 버전을 따라오지 못하면 다시 검토한다.
- 경계가 잡은 API 오류는 Next(`onCaughtError`)가 운영에서도 브라우저 콘솔에 남긴다(본인 응답이라 경계 위반은 아님, `useQuery` 분기 때는 남지 않았음). Sentry는 console을 수집하지 않고 breadcrumb도 지우므로 보내지 않는다. Sentry에 console 수집·breadcrumb을 켜면 이 경로를 다시 본다.
- `isApiError`는 `requestData` 안의 모든 오류(계약 위반 등 `category: 'unknown'` 포함)를 잡는다. 예전 `isError` 분기와 같은 범위다. 계약 위반을 따로 수집할지는 별도 결정이다.

## 검증

- `@suspensive/react` 3.21.4, peer `react ^18 || ^19`(저장소 React 19). Yarn PnP에서 설치 스크립트 없이 동작.
- 팔로우 요청: 받기 실패 뒤 다시 시도 테스트 추가, 기존 승인·거절·빈 상태·번치 없음 테스트 통과(`BunchFollows.test.tsx`).
- 경계가 잡은 오류를 React가 `console.error`로 남길 때 테스트 환경(happy-dom)이 오류 객체를 문자열로 바꾸다 실패해 Vitest가 처리되지 않은 오류로 센다. 경계 실패를 시험하는 테스트는 `console.error`를 막는다.
