# Data Fetching Rules

- API request·response 계약은 추측하지 않고 구현된 client, 타입, API 문서를 먼저 확인한다.
- transport와 공통 계약은 `@app/api-core`, 앱·도메인별 query와 화면 상태 처리는 각 앱 소스에 둔다.
- 공통 HTTP client는 인증·재시도 같은 transport만 담당한다. endpoint 함수는 앱 또는 feature에 두고, toast·Sentry·화면 알림은 UI 경계에서 처리한다.
- endpoint 함수는 React, TanStack Query, route, toast에 의존하지 않고 HTTP 요청과 앱이 소비할 계약 변환만 담당한다. query hook은 endpoint를 호출하고 cache·enabled·select 정책을, 화면은 사용자 상태 표현을 소유한다.
- OpenAPI 생성 계약은 `packages/api-core/src/generated/openapi.ts`에 둔다. 생성 파일은 endpoint 경계에서만 사용하고 UI에는 필요한 형태로 좁혀 전달한다.
- wire 필드명과 도메인 이름이 다르면(예: `pub_date` → `publishedAt`) raw 타입으로 먼저 받고 endpoint 경계에서 명시적으로 매핑한다. 필드명이 다른 응답을 `as`로 단언하면 타입 체크는 통과해도 값이 런타임에 `undefined`가 되는 버그로 이어진다.
- 모든 endpoint 응답은 zod 스키마로 검사한 뒤 쓴다. 생성 타입은 컴파일 타임 계약일 뿐이라 서버가 실제로 다른 값을 보내도 막지 못한다.
  - 스키마는 그 요청 함수 파일(`api/`)에 두고 타입은 `z.infer`로 얻는다. 여러 파일이 같은 스키마를 쓰거나 변환이 커지면 `model/`로 뺀다. Swagger에 있는 응답은 `schema satisfies z.ZodType<ApiContract<생성 타입>>`(`@app/api-core`)으로 생성 계약과 묶는다.
  - `ApiContract`는 생성 타입의 선택 필드를 생략과 null 모두 허용하도록 넓힌다. 중첩 객체와 배열 항목에도 같은 규칙을 적용한다. 서버가 둘 중 어느 쪽으로 보낼지 생성 타입만으로는 알 수 없어서다. 선택 필드는 스키마에서 `.nullish()`로 받는다.
  - 이 검사는 스키마 결과가 계약에 들어맞는지만 보는 단방향 검사다. 필수 필드 누락, 값 타입 오류, 계약에 없는 enum 값은 컴파일에서 잡는다. 계약에 없는 필드 추가, 계약보다 좁은 enum, 빠뜨린 선택 필드는 잡지 못하므로 스키마를 쓸 때 생성 타입과 직접 대조한다. 계약상 선택인 필드를 화면 때문에 필수로 받으면 그 이유를 스키마 주석에 남긴다.
  - Swagger에 아직 없는 응답만 노션 명세로 스키마를 쓰고, 올라오면 같은 방식으로 묶는다.
  - admin은 `apps/admin/src/api/http.ts`의 `requestData(path, schema, context, options)`로 같은 규칙(envelope 해제 → zod 검사 → `ApiError`)을 따른다. `check:contracts` 검사는 아직 web만 본다(2026-12-03 #706).
  - web은 `src/shared/api/client/bffApi.ts`의 `requestData(request, schema, context)`로 요청한다. 넘기는 응답 스키마는 Swagger 생성 타입과 `satisfies z.ZodType<ApiContract<…>>`로 묶는다. 화면에 필요한 필드만 받거나 계약보다 느슨하게 받아 묶지 못하면 선언 바로 위에 `// 계약 미연결: <이유>`를 적는다. `pnpm lint`의 `check:contracts`(`apps/web/scripts/check-response-contracts.mjs`)가 둘 다 없는 스키마를 막는다. 문서·주석의 「아직 생성 타입이 없다」 같은 설명은 낡기 쉬워서 이유를 검사로 드러낸다. envelope 해제, 스키마 검사, 오류 변환을 한곳에서 한다. HTTP 오류·실패 envelope·네트워크 오류·계약 위반은 모두 `ApiError`로 던지고, 계약 위반은 code `INVALID_RESPONSE`(category `validation`, 재시도 없음)다. category `validation`은 4xx 요청 오류에도 쓰이므로 계약 위반은 code로 구분한다. 어느 응답인지와 어긋난 위치는 화면 문구가 아니라 `data`(`context`, `issues`)에 담긴다. 계약 위반은 아래 「오류 보고 (web)」 기준으로 Sentry에 보낸다.
  - enum은 명세 값만 받는 닫힌 목록으로 둔다. 서버가 새 값을 보내면 화면이 추측하지 않고 계약 위반으로 드러난다.
  - `requestData`는 `data`가 있는 응답 전용이다. 본문 없는 204 응답은 본문을 읽지 않는다. 요청 함수에서 `bffApi.*`를 await하고 오류를 `normalizeError`로 감싼다(로그아웃 `shared/api/logout.ts` 기준). 같은 형태가 반복되면 `shared/api`의 공용 함수로 올린다.
  - 예외는 첫 진입의 가입 상태 선행 요청 하나다(#658, `routing-and-access.md` 「로그인·가입 상태 가드」). `(app)` layout 인라인 스크립트가 raw `fetch`로 먼저 받고, 세션 쿼리는 200 본문만 `parseData`(`requestData`와 같은 envelope 해제·스키마 검사)로 해석한다. 그 밖은 `null`로 넘겨 `bffApi` 요청이 다시 나간다.
  - 재발급까지 실패한 401은 `ApiError`(category `auth`)로만 전달된다. 403은 category `forbidden`이다. 재발급이 일시 장애(502·503·504·네트워크)로 실패하면 401로 바꾸지 않고 `server`·`network`로 전달한다(`api-boundary.md`). 화면이 같은 기준으로 쓰는 status 판정(볼 수 없음 400·403·404, 확정 거절 4xx)은 `src/shared/api/client/errorStatus.ts`를 쓴다. 로그인 화면으로 보내는 처리는 `AuthGate`가 가입 상태를 다시 읽을 때 맡고, `createBrowserApi`의 `onUnauthorized`는 연결하지 않는다(`shared/api/client/bffApi.ts`).
- TanStack Query query key는 안정적이고 도메인 의미가 드러나야 한다. key는 feature의 `queries/keys.ts` factory 함수만 만들고(web 기준, admin은 도메인 폴더의 `src/api/<도메인>/keys.ts`, `docs/architecture/app-structure.md` admin), queryOptions·hook·무효화 코드는 그 함수를 호출만 한다(배열을 직접 쓰지 않는다). feature key는 `{feature}.all`에서 시작해 도메인 이름 함수(예: `photoBoxKeys.photos(bunchId)` → `datedPhotos(bunchId)`)로 이어지고, 여러 feature가 함께 쓰는 `sharedKeys`(`shared/query/keys.ts`)는 `all` 없이 리소스 이름(`['bunch-members', bunchId]`)으로 시작한다. `@app/api-core`의 `createQueryKeys`(`all → lists/list`, `all → details/detail`)는 앱에서 아직 쓰지 않고 key는 손으로 쓴 객체다(2026-11-24 확인). response 결과를 바꾸는 filter·sort·cursor·id는 모두 key 함수 인자로 받고, 빈 값 제거 같은 정규화도 key 함수에서 한다. 일반 목록과 infinite 목록은 서로 다른 key를 쓰되 같은 prefix 아래에 둔다(예: `list(bunchId)` 아래 `list(bunchId, params)`와 `[...list(bunchId), 'infinite', params]`). 그러면 prefix 하나로 두 목록을 함께 invalidate할 수 있다.
- 일반 `useQuery`, `useSuspenseQuery`, infinite query, route prefetch는 화면의 loading 경계와 navigation 요구에 맞춰 선택한다. 구체적인 선택 기준은 아래 "Query 모드 선택"을 따른다.
- mutation 뒤 캐시 처리는 아래 "Mutation 캐시 동기화" 결정표를 따른다.
- optimistic update는 아래 3단계 계약을 모두 지킬 수 있을 때만 사용한다. 하나라도 근거 없이 생략되면 성공 응답 뒤 갱신을 선택한다.
  1. 요청 전: 같은 query key로 진행 중인 조회를 취소하고, 현재 캐시 값을 스냅샷으로 남긴 뒤 optimistic 값을 적용한다.
  2. 실패 시: 스냅샷으로 롤백하고 사용자에게 실패를 알린다. 롤백 없이 에러만 삼키는 optimistic update는 리뷰에서 반려한다.
  3. 완료 시(성공·실패 무관): 해당 query key를 invalidate해 서버 응답이 최종적으로 화면을 결정하게 한다.
     - 예외: mutation 응답이 바꾼 값 전체(예: 좋아요 여부와 수)를 돌려주고 대상이 infinite 목록이면, 성공했을 때에 한해 그 목록은 invalidate 대신 응답 값으로 캐시를 확정한다(받은 쪽 전부를 다시 받지 않게). 같은 데이터의 단건 캐시는 invalidate하고, 실패가 화면의 전제가 낡았다는 뜻(403·404·409)이면 목록도 invalidate한다. 되돌림은 목록 전체 스냅샷이 아니라 그 항목만 기준값으로 한다(`features/feed/queries/like.ts`).
  - 같은 데이터가 일반 목록과 infinite 목록에 함께 캐시돼 있으면 prefix로 `getQueriesData`(스냅샷)·`setQueriesData`(적용)를 하고, 두 캐시 모양(배열과 `pages`)을 모두 처리하는 갱신 함수 하나를 `lib/`에 순수 함수로 둔다.

## 파일 배치 (web)

API 연동 코드는 그 데이터를 쓰는 feature 안에 층별 폴더로 둔다. 폴더는 실제로 쓸 때만 만든다(web은 빈 폴더와 `.gitkeep`을 두지 않는다).

```text
apps/web/src/features/{feature}/
  api/           요청 함수(브라우저 → BFF). 백엔드 리소스 단위 파일
  queries/       keys.ts(key factory), 리소스별 queryOptions·mutation hook
  model/         (필요할 때) 여러 파일이 쓰는 응답 스키마·도메인 타입·변환
  hooks/         화면·흐름 hook(queries/의 options·mutation을 읽어 조합 가능)
apps/web/src/shared/query/     QueryClient 설정, 여러 feature가 함께 쓰는 query(승격 시)
apps/web/src/shared/providers/ QueryProvider(앱 공용 provider)
apps/web/src/app/api/[...path]/route.ts   범용 BFF 프록시
apps/web/src/app/api/bunches/[bunchId]/photos/route.ts   사진 업로드(presign 대행, 다른 method는 프록시)
apps/web/src/app/api/auth/*                인증 Route Handler(쿠키 발급·삭제)
```

- **`api/`**: HTTP 요청과 계약 변환만 한다. React·TanStack Query·`next/navigation`·디자인 시스템(toast 등)을 import하지 않는다. feature `api/`는 lint 규칙이 막고, `shared/api/`의 요청 함수도 같은 기준을 따른다(검사 대상 아님). 파일은 백엔드 리소스 단위(`api/nickname.ts`)로 나누고 함수 이름은 네트워크 동사(`get`, `create`, `update`, `remove`)로 시작한다. 경로는 BFF 기준(`/api/…`)이다.
- **`queries/`**: query key, `queryOptions`·`infiniteQueryOptions`, mutation hook을 둔다. `queryOptions`·`useMutation`·`useQueryClient`·`QueryClient`는 `queries/`, `src/shared/query/`, `QueryProvider`에서만 import한다(lint 강제, 타입 import는 어디서나 허용). 파일 이름은 `api/`와 맞춘다(`api/nickname.ts` ↔ `queries/nickname.ts`).
- **query hook은 기본으로 만들지 않는다.** 화면이 `useQuery(xxxQueryOptions(…))`처럼 options를 받아 읽는다(`useQuery`·`useSuspenseQuery`·`useInfiniteQuery`는 어디서나 사용 가능). 여러 query 조합이나 가공이 필요할 때만 `queries/`에 `use…Query`를 만든다.
- **mutation은 항상 `queries/`의 `use…Mutation` hook으로 만든다.** 캐시 동기화(아래 "Mutation 캐시 동기화")를 한곳에 모으기 위해서다. 화면 이동·toast 같은 화면 동작은 기본으로 화면이 `mutate(…, { onSuccess })`로 처리한다. 실패 문구는 `meta.errorMessage`로 공통 처리에 맡긴다. 요청 중 화면이 사라져도 반드시 실행돼야 하는 이동(로그아웃·탈퇴·가입 뒤 이동)과 `meta.errorMessage`로 나타낼 수 없는 조건부 실패 알림(이미 취소된 콕은 알리지 않음 등)은 mutation 정의에 두고 이유를 주석으로 남긴다. `queries/`의 조회 hook은 실패 알림을 띄우지 않고 실패 여부만 돌려준다(알림은 화면이 정함).
- **mutation 실패 알림은 공통 처리로 선언한다.** mutation에 `meta: { errorMessage }`(사용자 문구)를 주면 QueryClient의 `MutationCache.onError`가 그 문구를 toast로 띄운다. meta 타입은 TanStack Query `Register`로 고정한다. 서버 `error.message`는 문구 키라 그대로 보여 주지 않는다. code마다 다른 문구가 필요하거나 입력 칸 아래에 오류를 보여 주는 화면은 meta 없이 `mutate(…, { onError })`로 직접 처리한다. 성공 toast와 화면 이동은 계속 화면이 맡는다. 구현은 `src/shared/query/queryClient.ts`의 `MutationCache`와 `Register.mutationMeta`다.
- **`hooks/`**: 화면·흐름 hook을 둔다. `queries/`의 options를 `useQuery`로 읽거나 mutation hook을 불러 조합할 수 있다. query 정의(`queryOptions`)·mutation 정의·캐시 조작(`useQueryClient`)은 `queries/`에만 둔다(lint 강제).
- 여러 feature가 같은 요청·query를 실제로 함께 쓰고 계약이 안정되면 `src/shared`(`shared/query/`)로 옮긴다. 인증 세션(로그인·재발급·로그아웃)은 모든 BFF가 쓰는 공용 인프라라 처음부터 `src/shared/api/`에 둔다.
- API 연결 전 샘플 데이터는 `fixtures/`에 두고, MSW handler(`src/mocks/`)가 같은 계약으로 응답하게 한다(결정 기록 007). 화면은 요청을 보내는 구조(endpoint 함수 → query)로 만들고, 서버가 준비되면 MSW만 끈다. 서버 ID는 숫자(long)이므로 endpoint 경계에서 `src/shared/api/client/ids.ts`로 화면 문자열 id로 바꾼다. 화면·hook·query는 문자열 id만 넘기고, 서버 숫자로 바꾸는 `toWireId`·`requireWireId`는 `api/`에서만 쓴다(lint 강제, `apps/web/lint/import-boundaries.mjs`). 잘못된 id로 요청을 건너뛸지는 `isWireId`로 판단한다. 요청을 다시 보내도 한 번만 처리돼야 하는 요청(번들 초안 생성·발행, 번치 프로필 수정, 관리자 넘기기)은 `createIdempotencyKey()`로 만든 키를 `Idempotency-Key` 헤더로 보낸다. 키는 부를 때마다 새로 만들지 않는다. 응답을 못 받고 다시 누르면 같은 키를 보내야 서버가 같은 요청으로 알아본다. 같은 입력이면 같은 키를 쓰고, 성공하거나 서버가 확정 거절(4xx, 408·429 제외)하면 버린다(`src/shared/hooks/useIdempotencyKeys.ts`, #604). 키는 화면이 떠 있는 동안만 기억한다. 발행 번들 수정의 `X-Request-Id`처럼 서버가 상관 ID로만 쓰는 헤더는 멱등 키가 아니라 호출마다 새로 만든다.

### 예시

실제 기준 예시는 번치 멤버 목록(조회, 여러 feature가 써서 shared)과 번치 차단(쓰기, 실패 문구 `meta`)이다. 새 API는 이 파일들을 따라 만든다. 아래 코드는 실제 파일에서 주석을 줄였다(2026-11-24 기준).

- `src/shared/api/bunchMembers.ts`: 응답 zod 스키마(생성 계약과 `satisfies`로 묶음, 파일 안 비공개), 화면 모양으로 바꾸는 변환(숫자 id → 문자열), `requestData`로 요청. 조회 함수는 마지막 인자로 `signal`을 받아 ky에 넘긴다(mutation은 받지 않음. Query도 mutation에는 signal을 주지 않고, 끊어도 서버 처리는 계속돼 결과만 잃음)
- `src/shared/query/keys.ts`, `src/shared/query/bunchMembers.ts`: key factory와 `queryOptions`(앱을 열자마자 보이는 데이터라 `...persistedQuery`)
- `src/shared/api/bunchMembers.test.ts`, `src/shared/query/bunchMembers.test.tsx`: MSW 가짜 서버로 확인하는 테스트(`docs/workflows/testing.md`)
- 쓰기: `features/bunch-home/api/blocks.ts`, `queries/blocks.ts`(`useBlockBunchMutation`: 실패 문구 `meta`, 성공 뒤 관련 key 무효화), `src/mocks/handlers/blocks.ts`, 각 test
- optimistic 쓰기: `features/photo-box/queries/photos.ts`(`useDeletePhotosMutation`: 목록에서 먼저 빼고 실패하면 그 사진만 되돌린 뒤 `onSettled`에서 무효화. 고른 사진이 그사이 지워져 거절되면 서버에 없는 사진은 되돌리지 않고 `onError`에서 한 번만 다시 받으며, 다른 삭제가 진행 중이면 다시 받기를 마지막 삭제에 맡긴다). 실패 문구가 결과마다 달라 `meta` 없이 화면이 토스트를 띄운다.

```ts
// shared/api/bunchMembers.ts — 서버 응답 모양, 화면 모양, 요청 함수
const bunchMemberResponseSchema = z.object({
  memberId: z.number().int().positive(),
  nickname: z.string(),
  imageUrl: z.string().nullish(),
  role: z.enum(['OWNER', 'CO_OWNER', 'MEMBER']),
}) satisfies z.ZodType<ApiContract<components['schemas']['BunchMemberResponse']>>;
const bunchMembersResponseSchema = z.array(bunchMemberResponseSchema);

const toBunchMember = (member: z.infer<typeof bunchMemberResponseSchema>): BunchMember => ({
  id: toDomainId(member.memberId),
  name: member.nickname,
  avatarSrc:
    member.imageUrl && isSafeImageUrl(member.imageUrl) ? member.imageUrl : DEFAULT_PROFILE_IMAGE,
  role: member.role,
});

export const getBunchMembers = async (bunchId: string, signal?: AbortSignal) => {
  const members = await requestData(
    bffApi.get(`bunches/${encodeURIComponent(bunchId)}/members`, { signal: signal ?? null }),
    bunchMembersResponseSchema,
    'bunch members',
  );
  return members.map(toBunchMember);
};

// shared/query/keys.ts — key factory
export const sharedKeys = {
  bunchMembers: (bunchId: string | undefined) => ['bunch-members', bunchId] as const,
};

// shared/query/bunchMembers.ts — queryOptions(입력이 없으면 skipToken으로 요청하지 않음)
export const bunchMembersQueryOptions = (bunchId: string | undefined) =>
  queryOptions({
    queryKey: sharedKeys.bunchMembers(bunchId),
    // 화면 이탈·key 변경 때 Query가 signal로 진행 중 요청을 취소
    queryFn: bunchId ? ({ signal }) => getBunchMembers(bunchId, signal) : skipToken,
    ...persistedQuery,
  });

// features/bunch-home/queries/blocks.ts — mutation hook(캐시 동기화와 실패 문구만, 팔로우 끊기 등 일부 생략)
export const useBlockBunchMutation = (viewerId: string | null | undefined) => {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { errorMessage: BUNCH_HOME_MESSAGES.blockFailed },
    mutationFn: async ({ targetId }: { targetId: string }) => {
      if (!viewerId) throw new Error('차단할 내 번치가 없습니다.');
      await blockBunch(viewerId, targetId);
      // 기다려서 mutateAsync·isPending이 차단 목록 재요청 완료까지 대기
      await queryClient.invalidateQueries({ queryKey: bunchHomeKeys.blocks(viewerId) });
      void queryClient.invalidateQueries({ queryKey: bunchHomeKeys.otherBunch(targetId) });
    },
  });
};

// 화면 — 읽기와 화면 동작(성공 토스트·이동은 화면이 정함)
const { data: members } = useQuery(bunchMembersQueryOptions(bunchId));
const block = useBlockBunchMutation(viewerId);
block.mutate({ targetId }, { onSuccess: () => toast(BUNCH_HOME_MESSAGES.blockedDone(bunchName)) });
// 중복 제출은 block.isPending을 버튼 disabled에 연결해 막는다
```

`bffApi`는 `createBrowserApi()`로 만든 앱 공용 인스턴스이고 `requestData`와 함께 `src/shared/api/client/bffApi.ts`에 있다. QueryClient는 `src/shared/providers/`의 `QueryProvider`가 제공한다. `(app)` layout과 공개 초대 layout(`app/invite/layout.tsx`)이 각각 두므로 두 영역은 캐시를 공유하지 않는다(2026-11-24 확인). 서버 prefetch를 쓰게 되면 요청 단위 `getQueryClient` 구조로 바꾼다. 조회는 끊긴 연결(fetch 실패, ky `NetworkError`)을 3회, 시간 초과(10초)·출처를 모르는 network 오류·5xx를 1회 재시도한다(`createRetryPolicy`). 잠깐 끊긴 연결에서 오류 화면으로 바로 끝나지 않게 하려는 것이다. 시간 초과는 한 번에 10초라 여러 번 재시도하면 로딩이 너무 길어져 1회로 둔다. 간격은 TanStack 기본값(1·2·4초)이고, 오프라인이면 재시도를 멈췄다가 연결되면 이어 간다. 4xx와 mutation은 재시도하지 않는다.

조회의 기본 `staleTime`은 5분이고, 포커스 갱신(`refetchOnWindowFocus`)은 기본값(켜짐)을 유지한다. 5분 안에 화면이나 앱으로 돌아오면 다시 요청하지 않는다. 5분이 지난 뒤 돌아오면 새로 가져온다. 거의 바뀌지 않는 데이터는 그 `queryOptions`에서 `staleTime`을 늘린다. 다른 사용자의 행동으로 바뀌는 데이터(알림, 팔로우 요청 등)는 줄인다. 전역 기본값은 바꾸지 않는다.

### BFF 경로

일반 요청은 범용 BFF 프록시가 백엔드로 전달하므로 API를 붙일 때 Route Handler를 새로 만들지 않는다. BFF 경로 규칙과 전용 Route Handler를 만드는 기준은 `docs/architecture/api-boundary.md`를 따른다.

## Query 모드 선택

- `useSuspenseQuery`: 데이터 없이는 화면을 의미 있게 그릴 수 없고, 화면 하나를 감싸는 `QueryBoundary`(또는 route 수준) fallback으로 충분하며, `enabled`·`placeholderData`·수동 loading 분기가 필요 없고, 한 컴포넌트 안의 독립적인 suspense query가 여러 개라 waterfall이 생기지 않을 때 사용한다.
  - 받는 중·실패·다시 시도는 앱 공용 `QueryBoundary`(`shared/components/boundary/`, ADR 022)로 감싼다. 서버 렌더에서는 받는 중만 그리고, API 오류만 잡으며(렌더 버그는 위로 올려 오류 수집까지), 다시 시도는 이 경계 안의 실패한 query만 다시 받는다. 받는 중 안내는 경계의 늘 있는 상태 영역이 읽고, 다시 시도하면 초점은 경계 영역에 남는다. 실패 화면은 화면이 정한다(예: `BunchHomeError`).
  - 화면 전체 실패 안내를 보일지는 `shared/query/loadFailed.ts`의 `loadFailed(query)`(실패했고 받은 값이 없음)로 정한다. 다시 받는 중에도 실패 화면을 유지하고 「다시 시도」 버튼에 초점이 남는다. 받아 둔 값이 있으면 다시 받기가 실패해도 그 값을 보인다. 다시 받는 동안 받는 중 화면으로 바꾸는 화면(MY 프로필·추가 정보, 알림 설정)만 `fetchStatus === 'idle'`까지 본다. `null`을 값으로 받는 query는 「없음」과 구분되지 않아 `loadFailed`의 타입이 막는다. 모양은 `shared/components/layout/PageErrorState`다.
  - 앞 결과에 기대는 query는 컴포넌트를 나눠 차례로 읽는다. 원래 차례로 받던 화면만 옮겨 새 waterfall을 만들지 않는다(ADR 022). 또 `skipToken`이 든 queryOptions는 쓸 수 없으므로 값을 아는 경우의 정의를 따로 둔다(예: `bunchFollowRequestsQueryOptions`).
  - 새 화면은 위 조건을 만족하면 `useSuspenseQuery`를 기본으로 한다. 기존 화면은 기능을 바꿀 때 함께 옮길지 본다(2026-11-29 #613 검토, ADR 022).
  - 쓰지 않는 경우: 라이브러리 동작이라 옮기면 사용자가 보는 동작이 나빠진다. 경계는 받은 값이 없을 때의 첫 받기 실패만 받는다(TanStack Query `throwOnError` 기본값, 바꿀 수 없음).
    - 저장 캐시 query(`persistedQuery`·`persistedFirstPage`)다. suspend가 저장본 복원을 기다리지 않아 「지난 값을 먼저 보임」이 사라진다(TanStack Query 5.101.2에서 확인).
    - 받아 둔 값이 있어도 다시 받기의 응답 코드(403·404 등)나 실패에 따라 화면을 바꿔야 한다(다른 번치, 멤버 프로필). 옮기면 같은 규칙을 화면 안에 한 번 더 써야 한다.
  - 따져 볼 경우: 우리가 정한 요구라 바꿀 수 있다. 옮겨서 줄어드는 분기와 늘어나는 코드·바뀌는 동작을 비교해 정한다.
    - 다시 시도하는 동안 실패 안내와 버튼을 유지하고 초점을 버튼에 둔다. 경계는 다시 시도하면 받는 중으로 바뀌어 초점을 영역에 둔다(옮긴 화면은 이 방식).
    - 동시에 받던 요청이 경계 안에서 차례로 바뀐다. `usePrefetchQuery`·`usePrefetchInfiniteQuery`로 렌더 중에 미리 시작하면 막을 수 있다.
    - 탭·영역마다 따로 실패를 보이거나 실패해도 값을 비우고 화면은 둔다(팔로워·팔로잉, 요청 수). 영역마다 경계를 두면 되지만 보이지 않는 탭은 누른 뒤에야 받는다.
  - Suspense 조회에 들어올 때마다 다시 받기가 필요하면 `refetchOnMount: 'always'` 대신 `refetchOnEntry`(`shared/query/refetchOnEntry.ts`)를 쓴다. `'always'`는 경계가 방금 받은 값을 붙이자마자 한 번 더 요청한다. 기본 `staleTime`(5분)은 그대로라 포커스 복귀 때는 다시 받지 않는다. 번치 홈 알림·팔로우와 콕한 장소가 쓴다. 콕한 장소는 콕이 다른 탭(iOS 쉘은 탭마다 캐시가 따로)에서 생겨 이 캐시에 알릴 수 없어서다(#686).
- `useQuery`: 실행 조건이 있거나, 검색·필터·탭·form 상태가 fetch를 제어하거나, 이전 데이터를 화면에 유지해야 하거나, 화면 일부만 loading·error를 표시하거나, 수동 refetch가 상호작용의 일부이거나, 여러 독립 query를 한 컴포넌트에서 병렬로 시작해야 할 때 사용한다.
- `useInfiniteQuery`: 첫 렌더 이후 추가 페이지를 불러오고 다음 페이지 상태를 화면에서 바로 다뤄야 할 때 사용한다.
- `useSuspenseInfiniteQuery`: 첫 페이지가 route 진입에 필수이고 같은 Suspense fallback이 첫 fetch에도 맞을 때만 사용한다.
- Suspense 계열 query는 `enabled`, `placeholderData`, 커스텀 `throwOnError`를 지원하지 않는다. suspense 데이터는 렌더가 재개된 뒤에만 존재하므로, 응답 필드 자체가 nullable이 아니라면 `data ?? []`처럼 불필요한 방어 코드를 추가하지 않는다.
- 같은 query key를 finite query와 infinite query에 함께 쓰지 않는다.

## 미리 불러오기 (web)

다음 화면의 데이터를 미리 받는 방법은 두 단계로 도입한다. 도입 여부는 `docs/workflows/performance.md`의 "WebView 첫 화면 속도"대로 측정한 뒤 정한다. 1단계는 번치 더보기와 하위 화면에 처음 썼다(2026-11-20, #466). 첫 진입마다 로딩이 보이는 QA 제보가 있어 측정 전에 넣었고, 효과 측정과 2단계는 아직 하지 않았다.

### 1단계: 브라우저에서 미리 받기 (먼저)

- 이동 가능성이 높은 순간(셀을 누르기 시작할 때, 탭이 화면에 뜰 때 등)에 `queryClient.prefetchQuery(xxxQueryOptions(…))`를 부른다. 화면이 쓰는 것과 같은 `queryOptions`를 다시 쓰므로 key·요청·검사가 갈라지지 않는다.
- `queryClient`는 `queries/`에서만 쓸 수 있으므로 미리 받기도 `queries/`의 hook(`usePrefetch…`)으로 만들고 화면은 그 hook만 부른다.
- 요청이 브라우저 → BFF로 나가므로 MSW 가짜 서버와 401 재발급이 그대로 동작한다.
- 처음 쓴 곳(#466). 그 뒤 피드 번들 상세·댓글, 다른 번치 홈, 콕한 장소, 알림 설정, 사진 원본 등으로 늘었고, 각 feature `queries/`의 `usePrefetch…` hook이다(2026-11-24 기준 13개):
  - 번치 홈이 그려지면 멤버 목록을 미리 받는다(`usePrefetchMemberships`). 이 목록은 화면에 들어갈 때마다 다시 받는 설정(`staleTime: 0`)이다. 그래서 미리 받기에만 30초를 줘서 번치 홈을 오갈 때마다 요청하지 않게 한다.
  - 더보기 메뉴가 그려지면 차단 목록 첫 쪽을 미리 받는다(`usePrefetchBlockedBunches`).
  - 초대 링크는 발급 요청(POST)이라 메뉴를 열 때가 아니라 「멤버 초대」를 누르기 시작할 때 받는다(`shared/query/bunchInvitation.ts`의 `usePrefetchBunchInvitation`, 두 feature가 함께 쓰는 query라 `shared/query`에 둠).
- 이미 받은 데이터가 `staleTime`(기본 5분, query마다 다를 수 있음) 안이면 다시 요청하지 않으므로, 같은 화면을 오가는 곳에서 비용이 작다. 한 화면에서 수십 개를 미리 받는 곳(사진 격자 셀마다 등)에는 쓰지 않는다.

### 2단계: 서버에서 미리 받기와 스트리밍 SSR (실제 서버 연동 뒤)

서버 컴포넌트가 백엔드를 직접 불러 `dehydrate` → `HydrationBoundary`로 브라우저 캐시에 넘긴다. 첫 화면이 데이터와 함께 그려지고, `Suspense` 경계 단위로 준비된 부분부터 보낸다. 도입할 때 아래를 함께 바꾼다.

- MSW는 서버 요청을 가로채지 않는다. 백엔드 연동 전이거나 MSW로 진행하는 UT에서는 서버에서 미리 받기가 동작하지 않으므로, 실제 서버가 준비된 화면에만 쓴다.
- 서버 컴포넌트는 쿠키를 고쳐 쓸 수 없어 access 토큰이 만료돼도 재발급하지 못한다. 서버 쪽 요청이 401이면 미리 받기를 건너뛰고(오류로 렌더를 막지 않음), 브라우저가 평소처럼 받아 재발급 흐름을 탄다.
- `api/` 함수는 마지막 인자로 client를 받게 바꾼다(기본값 `bffApi`). 서버 client는 `createServerApi({ accessToken, baseUrl: API_BASE_URL + 'api/v1/' })`로 만들어 BFF와 같은 상대 경로(`bunches/1/members`)를 쓰게 하고, zod 검사와 화면 모양 변환은 그대로 다시 쓴다. 그래서 `api/` 함수의 경로는 지금처럼 BFF 기준 상대 경로로 쓰고, 전체 URL이나 `/api/` 접두사를 직접 넣지 않는다.
- QueryClient는 서버에서 요청마다 새로 만들고 브라우저에서는 하나를 유지하는 `getQueryClient` 구조로 바꾼다(위 `QueryProvider` 설명).
- 서버에서 받은 데이터도 `staleTime` 안에서는 브라우저가 다시 요청하지 않는다. 서버와 브라우저가 같은 요청을 중복 소유하지 않게 한 화면의 같은 데이터는 한쪽에서만 미리 받는다(`docs/architecture/routing-and-access.md`).

## 데이터별 캐시 정책 (web)

query마다 흩어진 설정 중 주요 데이터를 한 곳에서 보는 표다. 값을 바꾸면 이 표도 함께 고친다. 표에 없는 query는 각 `queries/` 파일을 본다. 기본값은 `staleTime` 5분(`shared/query/queryClient.ts`), 기기 저장 없음, 포커스 복귀·재연결 때 오래됐으면 다시 받기다. 주기 갱신은 화면이 가려지면 멈춘다(`refetchIntervalInBackground` 기본값).

| 데이터                          | 다시 받는 때                                                                                                                                                                    | 기기 저장                      | 미리 받기                                                                                           | 이유                                                                                                                                                                                                             |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 번치 홈 프로필·개수             | 보는 동안 30초마다(`LIVE_REFRESH`), 번치 전환 중 멈춤                                                                                                                           | 함                             | 번치 탭을 두 번 눌러 갈 내 번치(`usePrefetchBunchHome`)                                             | 다른 멤버의 가입·발행을 반영. 단건이라 요청이 가벼움                                                                                                                                                             |
| 완성된 번들·작성 중인 번들      | 홈 개수가 바뀔 때(`useRefetchListsOnCountChange`)와 기본값                                                                                                                      | 함(완성된 번들은 받은 쪽 모두) | 없음                                                                                                | 쪽 수만큼 요청이 늘어 주기 갱신에서 뺌                                                                                                                                                                           |
| 번치 멤버(멤버 화면)            | 보는 동안 30초마다                                                                                                                                                              | 안 함                          | 번치 홈에서 30초 안 다시 받지 않음                                                                  | 가입·내보내기 반영                                                                                                                                                                                               |
| 사진함(날짜 있는·모르는 사진)   | 사진함 화면은 들어올 때 받은 쪽 전부, 보는 동안 30초마다 두 목록의 첫 쪽만 받아 받아 둔 첫 쪽(주소 포함)과 다르면 그 목록을 처음부터(`usePhotoListPoll`). 번들·상세 화면은 30초 | 첫 쪽만                        | 없음                                                                                                | 다른 멤버가 지운 사진이 오래 남지 않게. 받은 쪽 전부를 주기로 받으면 1,000장에 1분 22건이라 첫 쪽 확인으로 줄임(4건, #755 쪽 수 계산을 30초 주기로 환산). 개수가 같은 채 뒤쪽만 바뀐 경우는 진입·앱 복귀 때 반영 |
| 피드                            | 들어올 때마다(`'always'`)                                                                                                                                                       | 첫 쪽만                        | 없음                                                                                                | 새 번들을 바로 보임                                                                                                                                                                                              |
| 번들 상세                       | 기본값                                                                                                                                                                          | 안 함                          | 피드 카드·번치 홈·다른 번치 화면에서(캐시가 있으면 그대로)                                          | 전환이 상세 첫 사진을 바로 그려야 함                                                                                                                                                                             |
| 코멘트·답글                     | 들어올 때마다                                                                                                                                                                   | 안 함                          | 피드에서                                                                                            | 다른 사람의 코멘트 반영                                                                                                                                                                                          |
| 번들 편집 기준 값               | 들어올 때만, 그 뒤 고정(`Infinity`)                                                                                                                                             | 안 함                          | 없음                                                                                                | 편집 중 revision이 바뀌면 충돌 감지를 건너뜀                                                                                                                                                                     |
| 번치 홈 알림·팔로우, 콕한 장소  | 들어올 때마다(`refetchOnEntry`, 내 번치 팔로우 화면의 요청 목록은 `'always'`)                                                                                                   | 안 함                          | 알림·팔로워·팔로잉·팔로우 요청은 번치 홈을 그린 뒤(`usePrefetchMyBunchLists`), 콕한 장소. 모두 30초 | 다른 탭에서 생긴 변경을 알릴 수 없음                                                                                                                                                                             |
| MY 프로필·추가 정보·알림 설정   | 들어올 때마다                                                                                                                                                                   | 안 함                          | 알림 설정(30초)                                                                                     | 다른 기기·화면에서 바뀔 수 있음                                                                                                                                                                                  |
| 번치 전환 목록, 번치 멤버(공용) | 기본값. 피드 화면은 알림 점 때문에 전환 목록을 30초마다, 작성 중인 번들 멤버 화면은 멤버를 들어올 때마다                                                                        | 함                             | 없음                                                                                                | 앱을 열자마자 보임. 알림 수만 주는 API가 없음(2026-11-23 생성 명세 확인)                                                                                                                                         |
| 로그인 상태                     | 기본값(비로그인이면 매번)                                                                                                                                                       | 안 함                          | 없음                                                                                                | 접근 판단은 서버 응답으로                                                                                                                                                                                        |
| 사진 원본 상세                  | 10분                                                                                                                                                                            | 안 함                          | 상세 이동 전                                                                                        | 서명 주소가 15분 넘게 남음                                                                                                                                                                                       |
| 초대 링크                       | 60초                                                                                                                                                                            | 안 함                          | 「멤버 초대」를 누르기 시작할 때                                                                    | 발급 요청(POST)                                                                                                                                                                                                  |
| 앱 업데이트 확인                | 확인 주기(`CHECK_INTERVAL_MS`)                                                                                                                                                  | 안 함                          | 없음                                                                                                | 업데이트한 앱이 이전 결과로 막히지 않게                                                                                                                                                                          |

## 캐시 영속화 (web)

앱을 다시 열면 지난 서버 상태를 먼저 보이고, 오래된 값은 뒤에서 다시 받는다. WebView 첫 화면이 요청을 모두 기다리지 않게 하려는 것이다(`docs/workflows/performance.md` 「WebView 첫 화면 속도」). 구현은 `src/shared/query/persistence.ts`와 `QueryProvider`(`PersistQueryClientProvider`)가 맡는다.

- 저장은 query마다 정한다. `queryOptions`에 `...persistedQuery`(`meta: { persist: true }`와 `gcTime` 24시간)나 첫 쪽만 저장하는 `...persistedFirstPage`(`meta.persistFirstPageOnly`도 켬)를 펼친 query만, 데이터를 받은 상태일 때 localStorage에 남긴다. 메모리에서 지워진 query는 저장본에서도 빠져서 `gcTime`을 저장 기간만큼 늘린다. 표시가 없으면 메모리에만 있다.
- 저장하는 것: 앱을 열자마자 보이는 화면의 데이터(지금은 번치 홈 프로필·완성된 번들·작성 중인 번들, 번치 전환 목록, 번치 멤버, 피드 첫 쪽, 사진함 첫 쪽). 이어서 받는 목록(완성된 번들)은 받은 쪽을 모두 저장하고, 복원 뒤 오래됐으면 받은 쪽을 처음부터 차례로 다시 받는다. 많이 받으면 localStorage 상한(약 5MB)에 가까워지고 복원 뒤 재요청이 쪽 수만큼 늘어나는 것은 감수한다(첫 화면을 바로 그리는 쪽을 택함).
- 피드와 사진함(날짜 있는 사진·날짜 모르는 사진)은 끝없이 이어 받는 목록이라 첫 쪽만 저장한다(`persistedFirstPage`, 저장할 때만 첫 쪽으로 줄이고 메모리의 목록은 그대로). 첫 화면에 필요한 것은 첫 쪽뿐이고, 받은 쪽을 모두 저장하면 저장본이 커지고 복원 뒤 다시 받는 쪽도 늘어난다. 둘 다 화면에 들어올 때 다시 받으므로(피드 `refetchOnMount: 'always'`, 사진함 화면 `staleTime: 0`, 번들·사진 상세 화면은 30초) 저장본은 다시 받는 동안만 보인다(#494, 2026-11-21). 번치를 바꾸거나 내보내진 뒤 이전 번치의 사진함 저장본은 화면에 쓰이지 않고(어느 번치를 볼지는 서버의 기본 번치로 정함) 데이터를 받은 지 24시간이 지나면 복원하지 않고, 그 뒤의 첫 저장(캐시가 바뀔 때)에서 저장본에서도 빠진다. 그 탭을 다시 열기 전까지는 기기에 남는다(저장 대상은 항목마다 받은 시각으로 거름. 저장본 시각은 저장할 때마다 새로 찍혀, 이것만 보면 다시 받지 않는 복원 데이터가 계속 이어짐). 다시 받기에 실패하면 피드는 안내 없이 저장본을 계속 보인다(사진함은 오래된 목록 안내).
- 저장하지 않는 것:
  - 로그인·가입 상태(`sharedKeys.session()`). 접근 판단은 항상 서버 응답으로 한다. 저장하면 로그아웃한 기기에 이전 사용자의 화면이 잠깐 보일 수 있다.
  - 어느 번치를 볼지 정하는 값(`members/me`의 기본 번치). 저장본이 오래되면 이전 번치 홈이 먼저 보였다가 바뀐다. 이 값만 서버에서 받고, 받은 번치의 홈 데이터는 저장본으로 바로 그린다. MY 화면의 프로필도 같은 응답이라 저장하지 않는다(로그인 확인 직후 받아 저장본이 있는 다른 탭과 같은 시점에 그려짐, #494 측정).
  - 편집 중이거나 동시 편집 대상인 데이터(번들 편집 화면의 내용). 번치 홈의 작성 중인 번들 목록은 홈을 그리는 데 필요해서 저장한다. 복원 뒤 5분이 지났으면 바로 다시 받는다.
  - 사진 원본 상세처럼 크거나, 오래 두면 의미가 바뀌는 데이터.
  - 한 번 보고 마는 화면의 데이터.
- 복원한 값은 받은 시각을 그대로 가져서, `staleTime`(5분)이 지났으면 화면에 보인 뒤 바로 다시 받는다. 화면은 복원 값과 새 값의 차이를 따로 다루지 않는다.
- 저장본은 24시간이 지나거나 빌드가 바뀌면(`NEXT_PUBLIC_APP_BUILD`) 버린다. 가짜 서버 여부(`NEXT_PUBLIC_API_MOCKING`)가 다를 때와, 같은 기기에서 TestFlight 테스터 쉘(User-Agent `BunchShell/staging`, #581)과 운영 쉘이 바뀔 때도 버린다(`persistBusterFor`). 저장하는 query의 응답 모양을 바꾸면 배포가 바뀌므로 따로 할 일은 없다. 개발 서버는 켤 때마다 버린다.
- 저장 키는 처음 연 화면의 첫 경로 조각(`bunch`·`feed`·`photos`·`my`, 앱 쉘 첫 화면 `/`는 빈 값)별로 나눈다. 앱 쉘의 탭 WebView 4개가 같은 origin이라, 한 키를 쓰면 각자 가진 query만으로 서로 덮어쓴다.
- 저장본에는 저장한 순간의 회원 ID를 함께 적는다. 회원이 확인되기 전에는 저장하지 않는다. `AuthGate`는 서버가 확인한 회원과 복원한 저장본의 회원이 다르거나(주인 표시가 없는 저장본 포함), 같은 화면에서 회원이 바뀌면 저장 대상 query와 모든 저장본을 지운 뒤에 화면을 그린다. 같은 origin의 다른 탭·WebView가 이전 사용자 데이터를 다시 써도 다음 사용자에게 복원되지 않게 하려는 것이다.
- 로그아웃·탈퇴에 성공하면 모든 저장본을 지운다. 비로그인이 확인될 때(`AuthGate`)도 저장 대상 query와 모든 저장본을 지운다. 세션 만료와, 로그아웃 직후 앱이 종료된 경우가 여기를 지난다.
- 번치 전환은 저장해 둔 값이 있어도 새 번치 홈을 서버에서 다시 받은 뒤 바꾼다.
- 테스트는 `createQueryWrapper`(영속화 없음)로 렌더한다. 저장 규칙 자체는 `persistence.test.ts`가 확인한다.

### 서명 사진 주소 만료 (web)

사진 주소는 만료 시간이 있는 서명 주소다(개발 백엔드 30분, 응답 공통 함수가 같은 파일이면 절반 넘게 남은 이전 주소를 재사용, `docs/architecture/motion.md`). 저장본과 켜 둔 앱의 캐시에는 만료된 주소가 남을 수 있다.

- `shared/query/SignedImageRecovery`(앱 레이아웃)가 서명 주소 이미지의 실패를 받아, 그 주소 문자열을 data에 가진 query만 무효로 하고 보이는 화면만 다시 받는다(#587). 이미지 실패는 어느 query에서 온 주소인지 모르는 전역 이벤트라, key factory 대신 data 내용으로 고르는 예외다.
- 같은 파일은 15분에 한 번만 다시 받는다(없는 사진이면 반복하지 않게). 이미지 실패는 장마다 따로 들어와 100ms 동안 모은 뒤 캐시를 한 번만 훑는다(같은 묶음 안에서는 같은 파일의 다른 주소도 함께 담음). 다음 쪽을 받는 중이면 끊고 처음 쪽부터 다시 받는다(받는 중인 다음 쪽 요청은 이전 쪽 주소를 바꾸지 않음). 그 밖에 진행 중인 요청은 이미 새 주소를 받아 오는 중이라 끊지 않는다. 다시 받다 실패해 이전 data를 보이는 query도 대상이다.
- 다시 받는 동안 WebKit 깨진 이미지 아이콘(파란 ?)이 보이지 않게, 불러오지 못한 `<img>`는 서명 주소가 아니어도 `data-image-failed`를 달아 투명하게 하고(`globals.css`, 감싼 상자의 배경이 보임) 다음 `load`에서 뗀다. 저장본에서 복원한 만료 주소로 앱을 다시 열 때 프로필 자리에 잠깐 보이던 증상이다. `visibility`가 아니라 `opacity`라 대체 텍스트는 보조 기술에 남는다.
- 이 표시는 `error` 이벤트를 받은 뒤에 붙어, 앱이 막 돌아와 바쁠 때는 그 전에 아이콘이 몇 프레임 보인다. 그래서 저장본을 복원할 때(`persistence.ts`의 `restoreClient`) 만료 주소를 먼저 표시한다(#770).
  - 주소의 서명 시각과 유효 시간(`X-Amz-Date`·`X-Amz-Expires`)으로 만료됐거나 1분 안에 만료될 주소 끝에 `#expired`를 붙인다. `globals.css`가 이 주소의 `<img>`를 첫 그림부터 투명하게 한다.
  - `#` 뒤는 요청에 실리지 않아 서명과 같은 파일 판단에 영향이 없다. 기기 캐시로 불러오면(`load`) 바로 보인다. `load`에서 붙는 `data-image-loaded` 표시는 같은 `<img>`의 `src`가 바뀌면 지워져, 새 주소는 다시 불러온 뒤에만 보인다.
  - 표시한 query는 무효(`isInvalidated`)로 복원해 `staleTime`과 상관없이 화면에 들어오면 다시 받고, 새 주소로 바뀌면 보인다. 기기 시계가 빨라 유효한 주소를 만료로 봐도 다시 받기로 풀린다.
  - 켜 둔 채 돌아온 앱(복원 없음)은 이 표시가 없어 위의 이벤트 처리만 받는다.
- `staleTime: Infinity`로 고정한 query(번들 수정의 기준 값 등)는 다시 받지 않는다(보고 있는 화면의 옵션, 없으면 마지막으로 받은 옵션으로 판단). 다시 받으면 편집 중 기준 revision이 조용히 바뀌어 충돌 감지를 건너뛴다.
- 사진을 그리는 컴포넌트는 불러오지 못한 상태를 주소별로 기억한다(`PhotoCell`·`PhotoDetailSlide`). 실패를 「이 칸은 깨짐」으로 굳히면 새 주소를 받아도 자리표시가 남아, 앱을 다시 켜야 보였다(#587, 저장본의 만료 주소로 첫 렌더가 실패한 경우).
- 사진 상세 원본 주소는 `staleTime` 10분이다(받은 주소는 15분 넘게 남음). 미리 받기는 `fetchQuery`라 이 시간이 지나면 새로 받는다.

## Mutation 캐시 동기화

| mutation 결과와 화면 흐름                           | 캐시 처리                                                   |
| --------------------------------------------------- | ----------------------------------------------------------- |
| 완전한 최신 entity가 반환되고 즉시 화면에 보여야 함 | 해당 detail key에 `setQueryData`                            |
| 저장에 성공하고 목록·다른 화면으로 이동함           | 이동할 화면이 읽는 query를 `invalidateQueries`              |
| 생성·삭제로 목록 순서·구성·개수·집계가 바뀜         | 영향받는 prefix를 `invalidateQueries`                       |
| 응답이 부분적이거나 서버 계산 필드를 알 수 없음     | entity를 추측해 만들지 않고 `invalidateQueries`             |
| 완전한 detail은 반환되지만 목록·개수도 함께 바뀜    | detail은 `setQueryData`, 목록·개수 prefix는 함께 invalidate |

- mutation endpoint 함수는 TanStack Query를 import하지 않는다. cache 동기화는 `queryClient`와 UI 부수효과에 접근 가능한 mutation hook이 담당한다.
- route가 바뀌어도 TanStack Query cache는 지워지지 않는다. 다시 마운트된 query가 다시 fetch되는 이유는 remount 자체가 아니라 invalidate가 stale로 표시했기 때문이다.
- `setQueryData`는 정확히 하나의 key만 갱신한다. 그 key가 다른 child key의 prefix이기도 하면 `exact: true`를 지정하거나, child도 함께 stale해질 때는 child prefix를 명시적으로 invalidate한다.
- 화면이 mutation을 완료로 취급하기 전에 refetch가 시작돼야 하면 invalidate를 `await`한다.
- mutation 직후 navigate하고 목적지의 loader·guard가 그 cache를 읽는다면, navigate 전에 `setQueryData`로 값을 확정하거나 invalidate를 `await`한다. 구독자가 없는 query는 invalidate가 stale 표시만 하고, fire-and-forget이면 loader가 갱신 전 cache를 읽어 이전 화면으로 되돌려 보내는 레이스가 생긴다(다른 프로젝트에서 WebKit E2E에서만 재현된 사례).
- 한 mutation이 여러 key를 함께 무효화해야 하면(예: 번들 발행 뒤 초안 목록과 번치 홈 번들 목록·개수) 무효화를 함수 하나로 묶어 mutation hook과 다른 화면이 같은 범위를 쓰게 한다. 같은 feature의 key만 다루면 그 feature의 `queries/`에, 다른 feature의 key까지 다루면 feature 내부를 서로 import하지 않도록 `src/shared/query/`에 둔다(web 기준, admin은 도메인 폴더의 `queries.ts`가 다른 도메인 `keys.ts`를 가져다 씀).
- 다른 feature의 캐시를 맞추는 일을 공용 key(`sharedKeys`) 무효화로 할 수 없어 route가 콜백으로 연결하면(예: 번들 수정 저장 뒤 피드·번들 상세를 맞추는 `BundleEdit`의 `onSaved`), 그 콜백은 필수 prop으로 둔다. 선택 prop이면 새 route가 연결을 빠뜨려도 검사가 잡지 못하고, 필수면 `pnpm typecheck`가 막는다(2026-11-30). 테스트에서도 `vi.fn()`을 넘긴다.
- 아직 소유하는 query가 없는 데이터를 위해 미리 query key나 cache 항목을 만들지 않는다.
- 일반적인 mutation 성공 처리에는 `resetQueries`, `removeQueries`를 사용하지 않는다.
- 서버 상태를 local state 또는 전역 store에 불필요하게 복제하지 않는다.
- loading, background loading, empty, error, disabled, success 상태는 화면의 책임 범위에서 빠뜨리지 않는다. retry 가능 여부와 사용자에게 보이는 오류 안내도 계약으로 취급한다.
- web에서는 server-only 경계와 browser client를 분리한다. cookie·secret을 client bundle로 보내지 않는다.
- admin에서는 route loader와 component query의 책임을 섞지 않고, 필요한 경우 route 수준에서 prefetch한다.
- 여러 app에서 같은 transport·생성 타입을 써도 endpoint와 query hook은 제품 의미가 같고 안정된 API일 때만 shared package로 승격한다. 공통화 전에는 각 app·feature 가까이에 둔다.

## 오류 보고 (web)

조회·mutation이 최종 실패하면 `createQueryClient`의 `QueryCache`·`MutationCache` `onError`가 `shared/lib/reportApiError.ts`를 거쳐 개발팀이 알아야 하는 오류만 Sentry로 보낸다(결정 기록 006의 수집 정책을 따름).

- 보고: 5xx(재시도 뒤), 분류하지 못한 오류(category `unknown`), 응답 계약 위반(code `INVALID_RESPONSE`), `ApiError`가 아닌 코드 결함.
- 제외: 401·403(세션·권한 흐름이 처리), 네트워크 오류(사용자 환경), 업무 4xx(화면이 안내). 취소된 조회는 TanStack Query가 `onError`를 부르지 않는다.
- 받는 사이 상태가 바뀌어 일부러 버린 응답(`DiscardedResponseError`)도 제외한다. 예: 콕한 장소를 받는 동안 지금 번치가 바뀜(2026-12-02, Sentry `pinned places bunch changed`).
  - 코드 결함이 아니라 다시 받기로 이어지는 예상된 경쟁이다. 서버가 저장을 반영하지 않은 실패(가입 반영·기본 번치 전환 확인)는 알아야 하므로 일반 `Error`로 두어 보고한다.
  - 한계: 서버가 계속 다른 번치의 목록을 주는 결함도 같은 오류라 Sentry에 남지 않는다. 재시도하지 않아 실패 횟수로 구분할 수 없고, 화면에는 넣지 않는다. PostHog `request_failed`의 `unknown` 집계에서만 보인다.
- `ApiError`는 응답 원문이 들어 있을 수 있는 message 대신 `API <category> <status> <code>` 고정 문구로 보내고, 같은 값으로 fingerprint를 붙여 묶는다. code는 오류 코드 형식(`/^[A-Z][A-Z0-9_]{0,40}$/`)일 때만 쓴다.
- 화면에서 직접 잡는 실패(공유 실패 등)는 그 화면이 `captureException`을 부른다. mutation을 거치지 않고 API를 부르는 대기열(번들 장소·픽, 제목 문서 불러오기)도 그 hook이 `reportApiError`를 부른다. 제목 문서의 청크 로드 실패는 오프라인이면 보내지 않는다.
- 번들 실시간 연결(`useBundleRealtime`)은 토큰 발급 실패(`reportApiError` 기준), STOMP ERROR frame, 구독 처리 함수의 예외, 온라인인데 최대 재연결 대기까지 이어진 실패를 보고한다. 붙자마자 끊기는 연결이 반복돼도 종류별로 10분에 한 번만 보내고, ERROR frame·재연결 실패는 frame 본문·헤더·주소·토큰 없이 `Realtime <종류>` 고정 문구와 fingerprint만 쓴다. 처리 함수 예외(`handler`)는 코드 결함이라 원인을 찾도록 원본 오류를 `['realtime', 'handler']` fingerprint로 보내고, 민감 정보는 `beforeSend`(`shared/config/sentry.ts`)가 가린다.
- 화면을 그리다 난 오류(API 오류가 아니라 `QueryBoundary`가 잡지 않는 렌더 오류)는 `app/(app)/error.tsx`가 앱 틀을 유지한 채 받는다(#626). 오류를 Sentry로 보내고 「다시 시도」와 「홈으로」를 보인다. 「다시 시도」는 Next의 `retry`로 서버 화면을 다시 받아 이 영역을 다시 그린다. 「홈으로」는 iOS 쉘이면 번치 탭으로 전환하고(`openTabPath`), 아니면 문서를 새로 받으며 번치 탭으로 간다. 헤더 뒤로 가기는 돌아갈 기록이 없으면 홈으로 보낸다.
  - 배포 뒤 같은 화면에서 늦게 받은 화면 조각이 새 배포에 없으면 `ChunkLoadError`가 난다. 이때는 보고 없이 30초에 한 번만 바로 새로고침한다. 화면 이동 중이면 Next가 빌드 ID를 비교해 먼저 새로고침하므로 이 경계까지 오지 않는다.
  - 겹쳐 띄운 화면(사진 상세 등 `@overlay`)은 이 경계 밖이라 `app/(app)/@overlay/error.tsx`가 같은 안내를 덮개로 보인다. `(app)` layout 자체(AuthGate·Provider)나 루트 layout이 터진 경우만 `app/global-error.tsx`가 맡는다.
- 요청 실패 빈도는 PostHog `request_failed` 이벤트로 센다(#626). 조회·mutation이 최종 실패할 때마다 종류(`requestFailureKind`: 끊긴 연결·시간 초과·출처 모를 network·5xx·4xx·unknown), 상태 코드, 조회의 시도 횟수와 배경 다시 받기 여부(`background`, 받은 데이터가 있던 조회)만 붙인다. 요청 주소·본문은 보내지 않는다. 다른 PostHog 이벤트처럼 동의한 회원에 묶이고 정제한 페이지 주소가 붙는다. 네트워크 오류는 Sentry에서 빼므로 재시도·토스트 정책의 효과는 이 이벤트로 본다.
- mutation 안에서 `fetchQuery`로 받은 조회가 실패하면 QueryCache와 MutationCache가 한 번씩 보고한다. 같은 fingerprint로 묶이므로 이슈는 하나지만 발생 수는 두 배로 보인다. `request_failed`도 같은 이유로 query 한 건·mutation 한 건으로 두 번 센다.
