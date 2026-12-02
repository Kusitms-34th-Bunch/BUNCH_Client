import { describe, expect, it } from 'vitest';
import { toReportsParams, validateReportsSearch } from './search';

describe('validateReportsSearch', () => {
  it('기본값은 URL에서 빼고 잘못된 값은 기본값으로 본다', () => {
    expect(
      validateReportsSearch({ tab: 'received', target: 'x', reason: 'all', q: ' ', page: '1' }),
    ).toEqual({
      tab: undefined,
      target: undefined,
      reason: undefined,
      result: undefined,
      q: undefined,
      sort: undefined,
      page: undefined,
    });
  });

  it('처리 결과는 조치 탭에서만 남긴다', () => {
    expect(validateReportsSearch({ tab: 'actioned', result: 'hidden' }).result).toBe('hidden');
    expect(validateReportsSearch({ tab: 'dismissed', result: 'hidden' }).result).toBe(undefined);
  });

  it('숫자만 있는 검색어도 문자열로 남긴다(라우터가 JSON으로 읽어 숫자로 들어옴)', () => {
    expect(validateReportsSearch({ q: 24 }).q).toBe('24');
  });

  it('요청 값으로 바꿀 때 빠진 값은 기본값을 채운다', () => {
    expect(toReportsParams({}, 6)).toEqual({
      tab: 'received',
      target: 'all',
      reason: 'all',
      result: 'all',
      q: '',
      sort: 'latest',
      page: 1,
      size: 6,
    });
  });
});
