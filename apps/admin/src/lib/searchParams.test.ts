import { describe, expect, it } from 'vitest';
import { pickSearchId } from './searchParams';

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
