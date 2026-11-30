import { NetworkError, TimeoutError } from 'ky';
import { describe, expect, it } from 'vitest';
import { ApiError } from './error';
import { createRetryPolicy, requestFailureKind } from './retryPolicy';

describe('createRetryPolicy', () => {
  const { shouldRetryQuery, shouldThrowQueryError } = createRetryPolicy();

  it('retries a 500 error once', () => {
    const error = new ApiError({ message: 'x', category: 'server', status: 500 });
    expect(shouldRetryQuery(0, error)).toBe(true);
    expect(shouldRetryQuery(1, error)).toBe(false);
  });

  it('retries a dropped connection three times', () => {
    const error = new ApiError({ message: 'x', category: 'network', cause: new TypeError('x') });
    expect(shouldRetryQuery(0, error)).toBe(true);
    expect(shouldRetryQuery(2, error)).toBe(true);
    expect(shouldRetryQuery(3, error)).toBe(false);
  });

  it('retries a ky network error three times', () => {
    const request = new Request('https://example.com');
    const error = new ApiError({
      message: 'x',
      category: 'network',
      cause: new NetworkError(request, { cause: new TypeError('x') }),
    });
    expect(shouldRetryQuery(2, error)).toBe(true);
    expect(shouldRetryQuery(3, error)).toBe(false);
  });

  it('retries a network error of unknown origin and a fetch timeout only once', () => {
    for (const cause of [undefined, new DOMException('x', 'TimeoutError')]) {
      const error = new ApiError({ message: 'x', category: 'network', cause });
      expect(shouldRetryQuery(0, error)).toBe(true);
      expect(shouldRetryQuery(1, error)).toBe(false);
    }
  });

  it('retries a timeout only once', () => {
    const error = new ApiError({
      message: 'x',
      category: 'network',
      cause: new TimeoutError(new Request('https://example.com')),
    });
    expect(shouldRetryQuery(0, error)).toBe(true);
    expect(shouldRetryQuery(1, error)).toBe(false);
  });

  it('does not retry a 400 error', () => {
    const error = new ApiError({ message: 'x', category: 'validation', status: 400 });
    expect(shouldRetryQuery(0, error)).toBe(false);
  });

  it('does not retry a non-ApiError', () => {
    expect(shouldRetryQuery(0, new Error('x'))).toBe(false);
  });

  it('throws for 500 errors and swallows 4xx', () => {
    expect(
      shouldThrowQueryError(new ApiError({ message: 'x', category: 'server', status: 500 })),
    ).toBe(true);
    expect(
      shouldThrowQueryError(new ApiError({ message: 'x', category: 'validation', status: 400 })),
    ).toBe(false);
  });

  it('respects a custom retry limit', () => {
    const policy = createRetryPolicy(2);
    const error = new ApiError({ message: 'x', category: 'server', status: 500 });
    expect(policy.shouldRetryQuery(1, error)).toBe(true);
    expect(policy.shouldRetryQuery(2, error)).toBe(false);
  });
});

describe('requestFailureKind', () => {
  const request = new Request('https://example.com');

  it('재시도 정책과 같은 기준으로 실패를 나눈다', () => {
    const network = (cause?: unknown) => new ApiError({ message: 'x', category: 'network', cause });
    expect(
      requestFailureKind(network(new NetworkError(request, { cause: new TypeError('x') }))),
    ).toBe('connection');
    expect(requestFailureKind(network(new TypeError('x')))).toBe('connection');
    expect(requestFailureKind(network(new TimeoutError(request)))).toBe('timeout');
    expect(requestFailureKind(network(new DOMException('x', 'TimeoutError')))).toBe('timeout');
    expect(requestFailureKind(network())).toBe('network');
    expect(
      requestFailureKind(new ApiError({ message: 'x', category: 'server', status: 503 })),
    ).toBe('server');
    expect(
      requestFailureKind(new ApiError({ message: 'x', category: 'validation', status: 400 })),
    ).toBe('client');
    expect(requestFailureKind(new ApiError({ message: 'x', category: 'unknown' }))).toBe('unknown');
    expect(requestFailureKind(new Error('x'))).toBe('unknown');
  });
});
