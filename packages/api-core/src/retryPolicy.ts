import { isNetworkError } from 'ky';
import { isApiError } from './error';

const DEFAULT_MAX_RETRY_COUNT = 1;
const DEFAULT_CONNECTION_RETRY_COUNT = 3;

// 연결이 끊겨 fetch가 실패한 오류(ky NetworkError, 재발급처럼 ky 밖 fetch는 TypeError). 시간 초과·출처를 모르는 오류는 아님
const isDroppedConnection = (cause: unknown) => isNetworkError(cause) || cause instanceof TypeError;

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
