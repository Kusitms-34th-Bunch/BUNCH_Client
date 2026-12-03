// BFF(같은 출처 `/api/`) 요청 도구. 토큰은 BFF의 httpOnly 쿠키라 화면이 다루지 않음
import type { z, ZodType } from 'zod';
import { normalizeError, parseOrThrow, unwrapEnvelope } from '@app/api-core';
import { createHttpClient } from '@app/api-core/http';

// BFF가 백엔드를 기다리는 10초보다 조금 길게
const TIMEOUT_MS = 12_000;

// 재시도는 TanStack Query에 맡김. `retry: 0`은 값 없음으로 보고 ky 기본 재시도가 켜져 limit로 끔
const client = createHttpClient({
  baseUrl: '/api/',
  timeoutMs: TIMEOUT_MS,
  retry: { limit: 0 },
});

type RequestOptions = Parameters<typeof client>[1];

/**
 * 성공 envelope의 `data`를 스키마로 검사해 반환, 모든 실패는 `ApiError`로 던짐
 * `path`는 `/api/` 뒤 부분, `context`는 오류 `data`에 남길 응답 이름
 */
export const requestData = async <Schema extends ZodType>(
  path: string,
  schema: Schema,
  context: string,
  options?: RequestOptions,
): Promise<z.infer<Schema>> => {
  try {
    const body: unknown = await client(path, options).json();
    return parseOrThrow<Schema>(schema, unwrapEnvelope(body), context);
  } catch (error) {
    throw normalizeError(error);
  }
};
