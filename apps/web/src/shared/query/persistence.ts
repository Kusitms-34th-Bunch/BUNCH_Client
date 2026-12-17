import type { PersistedClient, Persister } from '@tanstack/react-query-persist-client';
import { STAGING_SHELL_USER_AGENT } from '@app/bridge';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { type Query, type QueryClient, useQueryClient } from '@tanstack/react-query';
import { useEffect, useLayoutEffect, useSyncExternalStore } from 'react';
import { markExpiredSignedUrls } from '@/shared/api/client/stableSignedUrls';
import { bundleUploadStore } from '@/shared/lib/bundleUpload';
import { createListeners } from '@/shared/lib/listeners';

/**
 * 쿼리 캐시 영속화(docs/architecture/data-layer.md 「캐시 영속화」)
 * `persistedQuery`를 펼친 성공한 query만 localStorage에 남겨, 앱을 다시 열면 지난 데이터를 먼저 보이고 뒤에서 새로 받음
 * 로그인 상태(session)·기본 번치(`members/me`)는 저장하지 않음: 접근 판단과 어느 번치를 볼지는 항상 서버 응답으로 정함
 */
const STORAGE_PREFIX = 'bunch-query-cache:';

/** 저장본 최대 보관 시간(24시간). 지나면 복원하지 않음 */
export const PERSIST_MAX_AGE = 24 * 60 * 60 * 1000;

/**
 * 저장할 query의 옵션. 메모리에서 지워지면 저장본에서도 빠지므로 메모리 보관 시간(gcTime)도 저장 기간만큼 늘림
 * 앱을 열자마자 보이는 화면의 데이터에만 씀
 */
export const persistedQuery = { meta: { persist: true }, gcTime: PERSIST_MAX_AGE } as const;

/** 쪽 단위 목록(피드·사진함)을 첫 쪽만 저장하는 옵션. 복원 뒤 오래됐으면 첫 쪽부터 다시 받음 */
export const persistedFirstPage = {
  meta: { persist: true, persistFirstPageOnly: true },
  gcTime: PERSIST_MAX_AGE,
} as const;

type PagedData = { pages: unknown[]; pageParams: unknown[] };
const isPaged = (data: unknown): data is PagedData =>
  typeof data === 'object' &&
  data !== null &&
  Array.isArray((data as PagedData).pages) &&
  Array.isArray((data as PagedData).pageParams);

// 첫 쪽만 저장하도록 표시한 query의 받은 쪽을 첫 쪽으로 줄임(메모리의 캐시는 그대로)
const keepFirstPages = (client: PersistedClient): PersistedClient => ({
  ...client,
  clientState: {
    ...client.clientState,
    queries: client.clientState.queries.map((query) => {
      const { data } = query.state;
      if (!query.meta?.persistFirstPageOnly || !isPaged(data)) return query;
      const firstPage = { pages: data.pages.slice(0, 1), pageParams: data.pageParams.slice(0, 1) };
      return { ...query, state: { ...query.state, data: firstPage } };
    }),
  },
});

/**
 * 저장본을 쓸 수 있는 조건. 다르면 저장본을 복원하지 않고 버림: 배포(빌드), 가짜 서버 여부,
 * 백엔드 환경(TestFlight 테스터용 쉘은 개발 백엔드, #581). 같은 앱·출처라 저장소를 같이 써서 회원 ID가 겹쳐도 섞이지 않게
 */
export const persistBusterFor = (userAgent: string | undefined) =>
  `${process.env.NEXT_PUBLIC_APP_BUILD ?? ''}:${process.env.NEXT_PUBLIC_API_MOCKING ?? ''}:${
    userAgent?.includes(STAGING_SHELL_USER_AGENT) ? 'staging' : ''
  }`;

/** 이 브라우저의 저장본 조건(서버 렌더에서는 복원하지 않아 쓰이지 않음) */
export const PERSIST_BUSTER = persistBusterFor(
  typeof navigator === 'undefined' ? undefined : navigator.userAgent,
);

// 서버 렌더와 저장소를 쓸 수 없는 환경(사생활 보호 모드 등)은 undefined라 persister가 아무것도 하지 않음
const readStorage = () => {
  if (typeof window === 'undefined') return undefined;
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
};

// 처음 연 화면의 첫 경로 조각(bunch·feed·photos·my, `/`는 빈 값)별로 따로 저장
// 앱 쉘의 탭 WebView 4개가 같은 origin이라, 한 키를 쓰면 각자 가진 query만으로 서로 덮어씀
const entryKey = () =>
  `${STORAGE_PREFIX}${typeof window === 'undefined' ? '' : (window.location.pathname.split('/')[1] ?? '')}`;

// 저장본을 지운 뒤에는 회원이 다시 확인될 때까지 쓰지 않음(throttle로 늦게 오는 이전 회원의 쓰기 포함)
let writesBlocked = false;
const baseStorage = readStorage();
const guardedStorage = baseStorage && {
  getItem: (key: string) => baseStorage.getItem(key),
  setItem: (key: string, value: string) => {
    if (!writesBlocked) baseStorage.setItem(key, value);
  },
  removeItem: (key: string) => baseStorage.removeItem(key),
};

const storagePersister = createAsyncStoragePersister({
  storage: guardedStorage,
  key: entryKey(),
  throttleTime: 1000,
});

// 저장본이 누구의 데이터인지. 같은 origin의 다른 탭·WebView가 이전 사용자 데이터를 덮어써도 다음 사용자에게 복원되지 않게 함
type OwnedClient = PersistedClient & { owner?: string };
/** 이 화면(JS 문맥)에서 서버가 확인한 회원 ID. 확인 전(null)에는 저장하지 않고 화면도 그리지 않음 */
let contextOwner: string | null = null;
const ownerListeners = createListeners();
const setContextOwner = (owner: string | null) => {
  contextOwner = owner;
  ownerListeners.emit();
};
const subscribeOwner = ownerListeners.subscribe;
const getContextOwner = () => contextOwner;
/** 복원한 저장본의 회원 ID. 복원한 적 없으면 undefined, 주인 표시가 없는 저장본은 null */
let restoredOwner: string | null | undefined;

export const queryPersister: Persister = {
  // 저장을 부른 순간의 회원으로 표시(쓰기가 throttle로 늦어져도 그 사이 바뀐 회원으로 잘못 표시하지 않음)
  persistClient: (client) => {
    const owner = contextOwner;
    if (owner === null) return;
    const owned: OwnedClient = { ...keepFirstPages(client), owner };
    return storagePersister.persistClient(owned);
  },
  restoreClient: async () => {
    // tsgolint 오탐(단언을 빼면 owner 접근이 TS2339). PersistedClient에 owner를 더한 타입으로 읽음
    // oxlint-disable-next-line typescript/no-unnecessary-type-assertion
    const client = (await storagePersister.restoreClient()) as OwnedClient | undefined;
    if (!client) return client;
    restoredOwner = client.owner ?? null;
    const now = Date.now();
    // 저장본 시각과 별개로 받은 지 24시간이 지난 항목은 다시 메모리에 올리지 않음
    // 만료된 사진 주소는 표시를 붙여 다시 받기 전까지 깨진 이미지 아이콘 없이 숨김(#770)
    // 표시한 query는 무효로 복원: 기기 시계가 빨라 유효한 주소를 만료로 봐도 staleTime과 상관없이 바로 다시 받음
    const queries = client.clientState.queries
      .filter((query) => now - query.state.dataUpdatedAt < PERSIST_MAX_AGE)
      .map((query) => {
        const data = markExpiredSignedUrls(query.state.data, now);
        if (data === query.state.data) return query;
        return { ...query, state: { ...query.state, data, isInvalidated: true } };
      });
    return { ...client, clientState: { ...client.clientState, queries } };
  },
  removeClient: () => storagePersister.removeClient(),
};

/**
 * 저장 대상: 표시한 query 중 데이터를 받은 지 24시간이 안 된 것만(오류·로딩 상태는 남기지 않음)
 * 저장본 시각은 저장할 때마다 새로 찍혀, 다시 받지 않는 복원 데이터(이전 번치 사진함 등)가 계속 이어지지 않게 항목마다 기한을 봄
 */
export const shouldPersistQuery = (query: Query) =>
  query.meta?.persist === true &&
  query.state.status === 'success' &&
  Date.now() - query.state.dataUpdatedAt < PERSIST_MAX_AGE;

/** 모든 화면의 저장본을 지움(로그아웃·탈퇴 직후, 비로그인 확인) */
export const clearPersistedQueryStorage = () => {
  writesBlocked = true;
  // 다음 회원에게 이전 회원의 업로드 상태 줄(번치 이름·썸네일)이 보이지 않게 함
  bundleUploadStore.reset();
  const storage = readStorage();
  if (!storage) return;
  for (const key of Object.keys(storage)) {
    if (key.startsWith(STORAGE_PREFIX)) storage.removeItem(key);
  }
};

const clearPersisted = (queryClient: QueryClient) => {
  queryClient.removeQueries({ predicate: (query) => query.meta?.persist === true });
  clearPersistedQueryStorage();
};

/**
 * 비로그인이 확인되면 이전 사용자의 저장본과 메모리의 저장 대상 query를 지움(세션 만료)
 * 로그아웃·탈퇴는 성공 직후에도 지우고, 앱이 그 사이 종료돼도 다음 실행의 이 확인에서 지워짐
 */
export function useClearPersistedQueriesWhen(anonymous: boolean) {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!anonymous) return;
    restoredOwner = undefined;
    setContextOwner(null);
    clearPersisted(queryClient);
  }, [anonymous, queryClient]);
}

/**
 * 서버가 확인한 회원을 저장본의 주인으로 맞춤. 맞추기 전에는 false라 화면을 그리지 않음
 * 복원한 저장본이 다른 회원 것(또는 주인 표시 없음)이거나, 이 화면에서 회원이 바뀌었으면 저장 대상 query와 저장본을 지움
 */
export function usePersistedOwnerReady(memberId: string | undefined) {
  const queryClient = useQueryClient();
  const owner = useSyncExternalStore(subscribeOwner, getContextOwner, () => null);
  useLayoutEffect(() => {
    // 같은 회원이어도 그 뒤 다시 복원한 저장본(QueryProvider를 다시 붙임)은 주인을 다시 확인
    if (memberId === undefined || (contextOwner === memberId && restoredOwner === memberId)) return;
    const otherRestored = restoredOwner !== undefined && restoredOwner !== memberId;
    const switched = contextOwner !== null && contextOwner !== memberId;
    if (otherRestored || switched) clearPersisted(queryClient);
    restoredOwner = memberId;
    writesBlocked = false;
    setContextOwner(memberId);
  }, [memberId, queryClient]);
  return memberId !== undefined && owner === memberId;
}
