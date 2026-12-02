// 어드민 화면 → BFF(같은 출처의 `/api/`) 요청 도구. 토큰은 BFF의 httpOnly 쿠키라 화면이 다루지 않음
// 도메인별 `api.ts`만 씀(화면은 queries를 거침)
import type { z, ZodType } from 'zod';
import { normalizeError, parseOrThrow, unwrapEnvelope } from '@app/api-core';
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
 * 요청을 보내고 성공 envelope의 `data`를 스키마로 검사해 돌려줌(data-layer.md 「모든 endpoint 응답은 zod 스키마로 검사」)
 * HTTP 오류·실패 envelope·네트워크 오류·계약 위반은 모두 `ApiError`로 던짐(계약 위반은 code `INVALID_RESPONSE`)
 * 경로는 `/api/` 뒤 부분(예: `v1/admin/me`, `auth/login`), `context`는 오류 `data`에 남길 응답 이름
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
