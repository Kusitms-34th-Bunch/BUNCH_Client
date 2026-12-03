import { createRetryPolicy, isApiError } from '@app/api-core';
import { toast } from '@app/design-system';
import { MutationCache, QueryCache, QueryClient, type DefaultOptions } from '@tanstack/react-query';

declare module '@tanstack/react-query' {
  interface Register {
    queryMeta: {
      /** 로그인 여부 확인 요청. 첫 401은 공통 로그아웃 대신 route가 처리 */
      authCheck?: boolean;
      /** 실패 토스트 문구. 없으면 알리지 않음 */
      errorMessage?: string;
      /** 404는 화면이 대신 처리해 토스트를 띄우지 않음 */
      quietNotFound?: boolean;
    };
    mutationMeta: {
      /** 실패 토스트 문구. 없으면 화면이 직접 처리 */
      errorMessage?: string | ((_error: Error) => string);
    };
  }
}

type QueryClientOptions = {
  /** 401로 로그인이 풀렸을 때(기능명세 9.3.1 로직 2). 로그인 화면 이동은 호출자 */
  onUnauthorized?: (() => void) | undefined;
};

const isUnauthorized = (error: unknown) => isApiError(error) && error.status === 401;

// 끊긴 연결·시간 초과·5xx만 재시도(4xx는 즉시 실패해 만료 401이 바로 로그인 화면으로)
const { shouldRetryQuery } = createRetryPolicy();

/**
 * 실패 토스트를 화면 콜백이 아닌 여기서 띄워 요청 중 메뉴를 옮겨도 안내 유지
 * 401이면 토스트 없이 `onUnauthorized`
 */
export const createQueryClient = (
  defaultOptions?: DefaultOptions,
  { onUnauthorized }: QueryClientOptions = {},
) =>
  new QueryClient({
    defaultOptions: {
      ...defaultOptions,
      queries: { retry: shouldRetryQuery, ...defaultOptions?.queries },
    },
    queryCache: new QueryCache({
      onError: (error, query) => {
        if (isUnauthorized(error)) {
          // 캐시가 빈 내 정보의 401은 route가 처리, 로그인 뒤의 401은 만료라 공통 처리
          if (query.meta?.authCheck && query.state.data === undefined) return;
          onUnauthorized?.();
          return;
        }
        if (query.meta?.quietNotFound && isApiError(error) && error.status === 404) return;
        const message = query.meta?.errorMessage;
        if (message) toast(message);
      },
    }),
    mutationCache: new MutationCache({
      onError: (error, _variables, _context, mutation) => {
        if (isUnauthorized(error)) {
          onUnauthorized?.();
          return;
        }
        const message = mutation.meta?.errorMessage;
        const text = typeof message === 'function' ? message(error) : message;
        if (text) toast(text);
      },
    }),
  });
