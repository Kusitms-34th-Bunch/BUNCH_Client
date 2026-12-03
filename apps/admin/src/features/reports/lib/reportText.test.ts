import { describe, expect, it } from 'vitest';
import { withdrawnAuthor } from './reportText';

describe('withdrawnAuthor', () => {
  it('회원 ID가 있으면 「탈퇴한 회원 {ID}」, 없으면 뒤 공백 없이 「탈퇴한 회원」', () => {
    expect(withdrawnAuthor('10418')).toBe('탈퇴한 회원 10418');
    expect(withdrawnAuthor('')).toBe('탈퇴한 회원');
  });
});
