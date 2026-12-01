import { describe, expect, it } from 'vitest';
import { toMembersParams, validateMembersSearch } from './search';

describe('validateMembersSearch', () => {
  it('기본값은 URL에서 빼고 잘못된 값은 기본값으로 본다', () => {
    expect(
      validateMembersSearch({ tab: 'received', reason: 'x', q: '  ', sort: 'latest', page: '1' }),
    ).toEqual({
      tab: undefined,
      reason: undefined,
      q: undefined,
      sort: undefined,
      page: undefined,
    });
    expect(validateMembersSearch({ tab: 'nope', page: '-2' })).toMatchObject({
      tab: undefined,
      page: undefined,
    });
  });

  it('올바른 값은 남기고 요청 값으로 바꿀 때 빠진 값은 기본값을 채운다', () => {
    const search = validateMembersSearch({
      tab: 'actioned',
      reason: 'spam',
      q: ' 경진 ',
      sort: 'oldest',
      page: 3,
    });
    expect(search).toEqual({ tab: 'actioned', reason: 'spam', q: '경진', sort: 'oldest', page: 3 });
    expect(toMembersParams({}, 7)).toEqual({
      tab: 'received',
      reason: 'all',
      q: '',
      sort: 'latest',
      page: 1,
      size: 7,
    });
  });
});
