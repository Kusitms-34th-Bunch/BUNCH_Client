import { describe, expect, it } from 'vitest';
import { pickSearchId, pickSearchPage } from './searchParams';

describe('pickSearchId', () => {
  it('영문·숫자·밑줄로 된 ID는 문자열로 남긴다(숫자로 들어와도)', () => {
    expect(pickSearchId('b_2041')).toBe('b_2041');
    expect(pickSearchId(1029)).toBe('1029');
  });

  it('비었거나 다른 글자가 섞인 값은 버린다', () => {
    expect(pickSearchId('')).toBe(undefined);
    expect(pickSearchId('1029"]')).toBe(undefined);
    expect(pickSearchId({ id: 1 })).toBe(undefined);
  });
});

describe('pickSearchPage', () => {
  it('2 이상 정수만 남긴다(숫자로 들어와도)', () => {
    expect(pickSearchPage(3)).toBe(3);
    expect(pickSearchPage('2')).toBe(2);
    expect(pickSearchPage(1)).toBe(undefined);
    expect(pickSearchPage(-3)).toBe(undefined);
    expect(pickSearchPage(2.5)).toBe(undefined);
  });

  it('객체·안전하지 않은 큰 수는 오류 없이 버린다', () => {
    expect(pickSearchPage({ toString: null })).toBe(undefined);
    expect(pickSearchPage(1e21)).toBe(undefined);
  });
});
