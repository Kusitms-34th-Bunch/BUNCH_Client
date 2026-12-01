import type { ResponsePromise } from 'ky';
import type { z, ZodType } from 'zod';
import { normalizeError, parseOrThrow, unwrapEnvelope } from '@app/api-core';
import { createBrowserApi } from './browserClient';
import { stableSignedUrls } from './stableSignedUrls';

/**
 * 브라우저 → BFF 요청 클라이언트. feature `api/` 함수에서만 사용
 * 재발급까지 실패한 401은 ApiError(auth)로만 전달, 로그인 이동은 `AuthGate`가 가입 상태를 다시 읽을 때 맡고 `onUnauthorized`는 연결하지 않음
 */
export const bffApi = createBrowserApi();

/**
 * BFF 응답의 `data`를 스키마로 검사해 반환(envelope 해제 → zod 검사). 본문 없는 204 응답에는 사용 불가
 * HTTP 오류·실패 envelope·계약 위반·네트워크 오류는 모두 `ApiError`로 던짐(화면은 `code`로 분기)
 */
export const requestData = async <Schema extends ZodType>(
  request: ResponsePromise,
  schema: Schema,
  context: string,
): Promise<z.infer<Schema>> => {
  try {
    return parseData(await request.json(), schema, context);
  } catch (error) {
    throw normalizeError(error);
  }
};

/**
 * 이미 받은 BFF 응답 본문(JSON)을 `requestData`와 같은 규칙으로 검사해 반환. 실패는 `ApiError`로 던짐
 * 클라이언트를 거치지 않고 먼저 받은 응답(첫 진입의 세션 확인)에 씀
 */
export const parseData = <Schema extends ZodType>(
  json: unknown,
  schema: Schema,
  context: string,
): z.infer<Schema> => {
  try {
    return parseOrThrow<Schema>(schema, stableSignedUrls(unwrapEnvelope(json)), context);
  } catch (error) {
    throw normalizeError(error);
  }
};
