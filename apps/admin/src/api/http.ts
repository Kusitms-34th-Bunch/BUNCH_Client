// 어드민 화면 → BFF(같은 출처의 `/api/`) 요청 도구. 토큰은 BFF의 httpOnly 쿠키라 화면이 다루지 않음
// 도메인별 `api.ts`만 씀(화면은 queries를 거침)
import { normalizeError, unwrapEnvelope } from '@app/api-core';
import { createHttpClient } from '@app/api-core/http';

// BFF가 백엔드를 기다리는 10초보다 조금 길게
const TIMEOUT_MS = 12_000;

// 재시도는 TanStack Query 정책에 맡기고 transport는 한 번만 보냄
// `retry: 0`은 createHttpClient가 값 없음으로 보고 ky 기본 재시도(GET 2회)를 켜므로 limit로 끔
const client = createHttpClient({
  baseUrl: '/api/',
  timeoutMs: TIMEOUT_MS,
  retry: { limit: 0 },
});

/** 요청 옵션(method·json·body·signal 등, ky 옵션 그대로) */
export type RequestOptions = Parameters<typeof client>[1];

/**
 * 요청을 보내고 성공 envelope의 `data`를 돌려줌. 실패는 `ApiError`(상태·서버 오류 코드 포함)로 던짐
 * 경로는 `/api/` 뒤 부분(예: `v1/admin/me`, `auth/login`)
 */
export const requestJson = async <T>(path: string, options?: RequestOptions): Promise<T> => {
  try {
    const body: unknown = await client(path, options).json();
    return unwrapEnvelope<T>(body);
  } catch (error) {
    throw normalizeError(error);
  }
};
