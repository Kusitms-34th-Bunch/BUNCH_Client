import { describe, expect, it } from 'vitest';
import { formatDateTime } from './format';

describe('format', () => {
  it('일시를 「MM.DD HH:MM」로 보여 준다', () => {
    expect(formatDateTime(new Date(2026, 10, 1, 15, 3).toISOString())).toBe('11.01 15:03');
  });
});
