import { describe, expect, it } from 'vitest';
import { MEDIA_ROW_HEIGHT, rowsThatFit } from './useFittingRowCount';

describe('rowsThatFit', () => {
  it('행 49px·간격 12px 기준으로 남은 높이에 들어가는 행 수를 센다', () => {
    // 1440×900: 첫 행 355px, 남은 높이 900 - 355 - 98 = 447 → 7행
    expect(rowsThatFit(447, 5)).toBe(7);
    // 딱 8행(8×49 + 7×12 = 476)
    expect(rowsThatFit(476, 5)).toBe(8);
    expect(rowsThatFit(475, 5)).toBe(7);
  });

  it('창이 낮아도 최소 행 수는 지킨다', () => {
    expect(rowsThatFit(100, 5)).toBe(5);
  });

  it('썸네일 행은 행 높이 60으로 센다', () => {
    // 7행 = 7×60 + 6×12 = 492
    expect(rowsThatFit(492, 4, MEDIA_ROW_HEIGHT)).toBe(7);
    expect(rowsThatFit(491, 4, MEDIA_ROW_HEIGHT)).toBe(6);
  });
});
