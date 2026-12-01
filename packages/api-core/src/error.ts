import { isHTTPError, isNetworkError, isTimeoutError } from 'ky';

/** auth는 인증 만료(401), forbidden은 인증은 됐지만 권한 없음(403) */
export type ApiErrorCategory =
  | 'auth'
  | 'forbidden'
  | 'network'
  | 'server'
  | 'validation'
  | 'unknown';

export interface ApiErrorOptions {
  message: string;
  category: ApiErrorCategory;
  status?: number | undefined;
  code?: string | undefined;
  data?: unknown;
  cause?: unknown;
}

export class ApiError extends Error {
  category: ApiErrorCategory;
  status?: number | undefined;
  code?: string | undefined;
  data?: unknown;

  constructor({ message, category, status, code, data, cause }: ApiErrorOptions) {
    super(message, { cause });
    this.name = 'ApiError';
    this.category = category;
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

export const isApiError = (error: unknown): error is ApiError => error instanceof ApiError;

const categoryFromStatus = (status: number): ApiErrorCategory => {
  if (status === 401) return 'auth';
  if (status === 403) return 'forbidden';
  if (status >= 500) return 'server';
  if (status >= 400) return 'validation';
  return 'unknown';
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

// 서버 envelope(`{ success, data, error: { code, message } }`)과 BFF 응답(`{ code, message }`) 모두 지원
const errorBody = (data: unknown) => (isRecord(data) && isRecord(data.error) ? data.error : data);

const extractMessage = (data: unknown, fallback: string) => {
  const body = errorBody(data);
  if (isRecord(body) && typeof body.message === 'string') return body.message;
  return fallback;
};

const extractCode = (data: unknown) => {
  const body = errorBody(data);
  if (isRecord(body) && typeof body.code === 'string') return body.code;
  return undefined;
};

export type ErrorMessageOverrides = Record<string, string>;

/**
 * HTTP 실패 응답(상태 코드와 읽은 본문)을 `ApiError`로. ky를 거치지 않은 응답(앱 쉘의 백그라운드 업로드 등)도 같은 분류·코드로 다루려고 공개
 */
export const apiErrorFromResponse = (
  status: number,
  data: unknown,
  {
    fallbackMessage = `Request failed with status code ${status}`,
    messageOverrides,
    cause,
  }: {
    fallbackMessage?: string | undefined;
    messageOverrides?: ErrorMessageOverrides | undefined;
    cause?: unknown;
  } = {},
): ApiError => {
  const code = extractCode(data);
  const override = code ? messageOverrides?.[code] : undefined;
  return new ApiError({
    message: override ?? extractMessage(data, fallbackMessage),
    category: categoryFromStatus(status),
    status,
    code,
    data,
    cause,
  });
};

export const normalizeError = (
  error: unknown,
  messageOverrides?: ErrorMessageOverrides,
): ApiError => {
  if (isApiError(error)) return error;

  if (isHTTPError(error)) {
    return apiErrorFromResponse(error.response.status, error.data, {
      fallbackMessage: error.message,
      messageOverrides,
      cause: error,
    });
  }

  if (isTimeoutError(error) || isNetworkError(error)) {
    return new ApiError({ message: error.message, category: 'network', cause: error });
  }

  if (error instanceof Error) {
    return new ApiError({ message: error.message, category: 'unknown', cause: error });
  }

  return new ApiError({ message: 'Unknown error', category: 'unknown', cause: error });
};
