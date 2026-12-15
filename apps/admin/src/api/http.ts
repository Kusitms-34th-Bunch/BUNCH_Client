// 백엔드 어드민 API 요청 도구. 토큰은 백엔드의 httpOnly 쿠키라 화면이 다루지 않음(결정 041-admin-direct-api)
import type { z, ZodType } from 'zod';
import { normalizeError, parseOrThrow, unwrapEnvelope } from '@app/api-core';
import { createHttpClient } from '@app/api-core/http';

// 사진을 함께 보내는 스팟 저장은 따로 길게 줌(spots/api.ts)
const TIMEOUT_MS = 12_000;

// 비어 있으면 같은 출처(테스트·E2E, 로컬은 Vite가 백엔드로 전달). 운영 빌드 누락은 배포 workflow가 막음
const API_ORIGIN = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '');

// 재시도는 TanStack Query에 맡김. `retry: 0`은 값 없음으로 보고 ky 기본 재시도가 켜져 limit로 끔
const client = createHttpClient({
  baseUrl: `${API_ORIGIN}/api/`,
  timeoutMs: TIMEOUT_MS,
  retry: { limit: 0 },
  // 백엔드가 다른 출처라 쿠키를 주고받으려면 필요
  credentials: 'include',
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
