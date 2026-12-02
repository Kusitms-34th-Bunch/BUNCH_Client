import { describe, expect, it } from 'vitest';
import { toSuspensionsView, validateSuspensionsSearch } from './search';

describe('validateSuspensionsSearch', () => {
  it('기본값은 URL에서 빼고 잘못된 값은 기본값으로 본다', () => {
    expect(
      validateSuspensionsSearch({
        tab: 'members',
        status: 'all',
        q: '  ',
        sort: 'latest',
        page: '1',
      }),
    ).toEqual({
      tab: undefined,
      status: undefined,
      q: undefined,
      sort: undefined,
      page: undefined,
    });
    expect(validateSuspensionsSearch({ tab: 'nope', status: 'x', page: '-2' })).toMatchObject({
      tab: undefined,
      status: undefined,
      page: undefined,
    });
  });

  it('해제 임박순은 정지 중에서만 남긴다', () => {
    expect(validateSuspensionsSearch({ status: 'released', sort: 'releaseSoon' }).sort).toBe(
      undefined,
    );
    expect(validateSuspensionsSearch({ status: 'suspended', sort: 'releaseSoon' }).sort).toBe(
      'releaseSoon',
    );
  });

  it('올바른 값은 남기고 화면 값으로 바꿀 때 빠진 값은 기본값을 채운다', () => {
    const search = validateSuspensionsSearch({
      tab: 'bunches',
      status: 'suspended',
      q: ' 빵 ',
      sort: 'releaseSoon',
      page: 3,
    });
    expect(search).toEqual({
      tab: 'bunches',
      status: 'suspended',
      q: '빵',
      sort: 'releaseSoon',
      page: 3,
    });
    expect(toSuspensionsView({}, 7)).toEqual({
      tab: 'members',
      params: { status: 'all', q: '', sort: 'latest', page: 1, size: 7 },
    });
  });

  it('숫자만 있는 검색어도 문자열로 남긴다(라우터가 JSON으로 읽어 숫자로 들어옴)', () => {
    expect(validateSuspensionsSearch({ q: 123 }).q).toBe('123');
  });

  it('신고 내역부터 보여 주기는 열 대상이 있을 때만 남긴다', () => {
    expect(validateSuspensionsSearch({ view: 'reports' }).view).toBe(undefined);
    expect(validateSuspensionsSearch({ open: 'b_2041', view: 'reports' }).view).toBe('reports');
  });
});
