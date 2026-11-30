import { isNetworkError, isTimeoutError } from 'ky';
import { isApiError } from './error';

const DEFAULT_MAX_RETRY_COUNT = 1;
const DEFAULT_CONNECTION_RETRY_COUNT = 3;

// 연결이 끊겨 fetch가 실패한 오류(ky NetworkError, 재발급처럼 ky 밖 fetch는 TypeError). 시간 초과·출처를 모르는 오류는 아님
const isDroppedConnection = (cause: unknown) => isNetworkError(cause) || cause instanceof TypeError;

export type RequestFailureKind =
  | 'connection'
  | 'timeout'
  | 'network'
  | 'server'
  | 'client'
  | 'unknown';

/** 요청 실패 종류(재시도 정책과 같은 끊김 판정에 시간 초과를 더 나눔, 실패 횟수 측정용). network는 둘 다 아닌 연결 오류 */
export const requestFailureKind = (error: unknown): RequestFailureKind => {
  if (!isApiError(error)) return 'unknown';
  if (error.category === 'network') {
    if (isDroppedConnection(error.cause)) return 'connection';
    return isTimeoutError(error.cause) ? 'timeout' : 'network';
  }
  if (typeof error.status === 'number') return error.status >= 500 ? 'server' : 'client';
  return 'unknown';
};

/**
 * 조회 재시도: 끊긴 연결은 `connectionRetryCount`번(잠깐 끊긴 연결에서 바로 오류로 끝나지 않게)
 * 시간 초과·그 밖의 network·5xx는 `maxRetryCount`번(시간 초과는 한 번이 10초라 여러 번이면 로딩이 너무 길어짐), 그 밖은 재시도 없음
 */
export const createRetryPolicy = (
  maxRetryCount = DEFAULT_MAX_RETRY_COUNT,
  connectionRetryCount = DEFAULT_CONNECTION_RETRY_COUNT,
) => {
  const shouldRetryQuery = (failureCount: number, error: unknown) => {
    if (!isApiError(error)) return false;
    if (error.category === 'network' && isDroppedConnection(error.cause)) {
      return failureCount < Math.max(maxRetryCount, connectionRetryCount);
    }
    if (failureCount >= maxRetryCount) return false;
    if (error.category === 'network') return true;
    return typeof error.status === 'number' && error.status >= 500;
  };

  const shouldThrowQueryError = (error: unknown) => {
    if (!isApiError(error)) return true;
    return typeof error.status === 'number' && error.status >= 500;
  };

  return { shouldRetryQuery, shouldThrowQueryError };
};
