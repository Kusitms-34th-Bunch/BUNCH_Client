import { createRetryPolicy, normalizeError, requestFailureKind } from '@app/api-core';
import { toast } from '@app/design-system';
import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { captureRequestFailure } from '../config/posthog';
import { reportApiError } from '../lib/reportApiError';

declare module '@tanstack/react-query' {
  // 모듈 보강이라 사용처가 없음(TanStack Query가 meta 타입으로 읽음)
  // eslint-disable-next-line unused-imports/no-unused-vars
  interface Register {
    queryMeta: {
      /** true면 앱을 다시 열 때 복원하도록 저장(`shared/query/persistence.ts`, 로그인 상태·민감한 화면에는 쓰지 않음) */
      persist?: boolean;
      /** 쪽 단위 목록의 첫 쪽만 저장(저장본 크기와 복원 뒤 다시 받는 쪽 수를 줄임) */
      persistFirstPageOnly?: boolean;
    };
    mutationMeta: {
      /** 실패하면 띄울 토스트 문구. 없으면 공통 알림 없이 화면이 직접 처리 */
      errorMessage?: string;
    };
  }
}

const { shouldRetryQuery } = createRetryPolicy();

// 실패 종류·상태 코드·시도 횟수만(요청 주소·본문 없이) 재시도·토스트 개선의 효과를 보려고 셈
// 조회만: 시도 횟수, 받은 데이터가 있던 다시 받기인지(배경). mutation은 재시도 없고 onError가 횟수를 올리기 전에 불림
const countFailure = (
  operation: 'query' | 'mutation',
  error: unknown,
  query?: { failureCount: number; background: boolean },
) => {
  const normalized = normalizeError(error);
  captureRequestFailure({
    operation,
    kind: requestFailureKind(normalized),
    status: normalized.status ?? null,
    ...(query && { failure_count: query.failureCount, background: query.background }),
  });
};

/** 조회 기본 staleTime(5분) */
export const DEFAULT_STALE_TIME = 5 * 60 * 1000;

/**
 * 앱 공용 QueryClient. 조회는 끊긴 연결 3회, 시간 초과·5xx 1회 재시도(createRetryPolicy), 4xx·mutation은 재시도 없음
 * 401 재발급 뒤 재시도는 browserClient가 별도로 처리
 * 기본 staleTime 5분: 5분 안에 돌아오면 다시 요청하지 않고, 지난 뒤 화면 진입·앱 복귀(포커스) 때 갱신
 * mutation 실패는 `meta.errorMessage`가 있을 때만 토스트(서버 `error.message`는 문구 키라 보여 주지 않음)
 * 조회·mutation의 최종 실패 중 개발팀이 알아야 하는 것만 Sentry로 보고(`reportApiError`), 실패 종류별 빈도는 PostHog로 셈
 */
export const createQueryClient = () =>
  new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => {
        reportApiError(error);
        countFailure('query', error, {
          failureCount: query.state.fetchFailureCount,
          background: query.state.data !== undefined,
        });
      },
    }),
    mutationCache: new MutationCache({
      onError: (error, _variables, _context, mutation) => {
        reportApiError(error);
        countFailure('mutation', error);
        const message = mutation.meta?.errorMessage;
        if (message) toast(message);
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: DEFAULT_STALE_TIME,
        retry: (failureCount, error) => shouldRetryQuery(failureCount, normalizeError(error)),
      },
      mutations: { retry: false },
    },
  });
