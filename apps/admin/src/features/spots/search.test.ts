import { describe, expect, it } from 'vitest';
import { toSpotsParams, validateSpotsSearch } from './search';

describe('validateSpotsSearch', () => {
  it('기본값은 URL에서 빠지고 잘못된 값도 기본값으로 처리한다', () => {
    expect(
      validateSpotsSearch({ tab: 'all', field: 'all', sort: 'latest', page: 1, q: '  ' }),
    ).toEqual({ tab: undefined, field: undefined, q: undefined, sort: undefined, page: undefined });
    expect(validateSpotsSearch({ tab: 'bogus', field: 'x', page: -3 })).toEqual({
      tab: undefined,
      field: undefined,
      q: undefined,
      sort: undefined,
      page: undefined,
    });
  });

  it('숫자만 있는 검색어도 문자열로 남긴다(라우터가 숫자로 줌)', () => {
    expect(validateSpotsSearch({ q: 123 }).q).toBe('123');
  });

  it('유효한 값은 남기고 요청 값으로 바꾼다', () => {
    const search = validateSpotsSearch({
      tab: 'ended',
      field: 'location',
      sort: 'oldest',
      page: 2,
      q: '성수',
    });
    expect(search).toEqual({ tab: 'ended', field: 'location', q: '성수', sort: 'oldest', page: 2 });
    expect(toSpotsParams(search, 8)).toEqual({
      tab: 'ended',
      field: 'location',
      q: '성수',
      sort: 'oldest',
      page: 2,
      size: 8,
    });
    expect(toSpotsParams({}, 4)).toMatchObject({
      tab: 'all',
      field: 'all',
      sort: 'latest',
      page: 1,
    });
  });
});
