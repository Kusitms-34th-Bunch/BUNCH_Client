import { createRetryPolicy, isApiError } from '@app/api-core';
import { toast } from '@app/design-system';
import { MutationCache, QueryCache, QueryClient, type DefaultOptions } from '@tanstack/react-query';

declare module '@tanstack/react-query' {
  interface Register {
    queryMeta: {
      /** 로그인 여부를 확인하는 요청(내 정보). 401이어도 공통 로그아웃 처리를 하지 않고 route가 로그인 화면으로 보냄 */
      authCheck?: boolean;
      /** 실패하면 띄울 토스트 문구. 없으면 알리지 않음(배지 건수처럼 실패해도 화면이 0으로 보는 조회) */
      errorMessage?: string;
    };
    mutationMeta: {
      /** 실패하면 띄울 토스트 문구(오류에 따라 다르면 함수). 없으면 공통 알림 없이 화면이 직접 처리 */
      errorMessage?: string | ((_error: Error) => string);
    };
  }
}

export type QueryClientOptions = {
  /** 로그인이 풀렸을 때(401: 1시간 동안 요청이 없어 만료·로그아웃된 토큰, 기능명세 9.3.1 로직 2). 로그인 화면 이동은 호출자 */
  onUnauthorized?: (() => void) | undefined;
};

const isUnauthorized = (error: unknown) => isApiError(error) && error.status === 401;

// 조회 재시도는 web과 같은 정책(끊긴 연결·시간 초과·5xx만, 4xx는 바로 실패해 만료 401을 기다리지 않고 로그인 화면으로)
const { shouldRetryQuery } = createRetryPolicy();

/**
 * 어드민 QueryClient. 조회·mutation 실패는 `meta.errorMessage`가 있을 때만 토스트
 * 화면 콜백이 아니라 여기서 띄워, 요청 중 다른 메뉴로 가도 안내가 사라지지 않고 화면마다 같은 처리를 반복하지 않음
 * 어느 요청이든 401이면 `onUnauthorized`(로그인이 풀린 뒤라 실패 토스트는 띄우지 않음)
 * 테스트도 같은 공통 처리를 쓰도록 기본 옵션(예: 재시도 끄기)만 받음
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
          // 로그인 여부를 처음 확인하는 요청(캐시가 빈 내 정보)의 401은 route가 처리. 로그인한 뒤 다시 받은 내 정보의 401은 만료라 공통 처리
          if (query.meta?.authCheck && query.state.data === undefined) return;
          onUnauthorized?.();
          return;
        }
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
