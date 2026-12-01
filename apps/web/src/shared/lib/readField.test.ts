import { describe, expect, it } from 'vitest';
import { readField } from './readField';

describe('readField', () => {
  it('객체의 자기 키 값을 꺼낸다', () => {
    expect(readField({ code: 'AUTH_001' }, 'code')).toBe('AUTH_001');
    expect(readField(readField({ data: { id: 1 } }, 'data'), 'id')).toBe(1);
  });

  it('객체가 아니거나 키가 없거나 상속된 키면 undefined', () => {
    expect(readField(null, 'code')).toBeUndefined();
    expect(readField(undefined, 'code')).toBeUndefined();
    expect(readField('text', 'length')).toBeUndefined();
    expect(readField({}, 'code')).toBeUndefined();
    expect(readField({}, 'toString')).toBeUndefined();
  });
});
