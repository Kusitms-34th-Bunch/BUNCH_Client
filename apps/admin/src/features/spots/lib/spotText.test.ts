import { describe, expect, it } from 'vitest';
import type { SpotDetail } from '@/api/spots/types';
import {
  dailyAverage,
  elapsedDays,
  performancePeriodText,
  ratioText,
  registeredPeriodText,
} from './spotText';

const spot = (status: SpotDetail['status']): SpotDetail => ({
  id: '0012',
  name: '플로디스튜디오',
  intro: '',
  locationGuide: '',
  thumbnailUrl: null,
  status,
  startDate: '2026-11-10',
  endDate: '2026-11-30',
  pickCount: 0,
  hiddenCount: 0,
  createdAt: '2026-11-01T01:00:00Z',
  tags: [],
  place: null,
  linkUrl: null,
  metrics: null,
  history: [],
});

// Figma 상세 예시(8377:126275)의 오늘: 한국 시간 11월 18일 15:00(시작일 11월 10일이 1일째라 9일째)
const TODAY = new Date('2026-11-18T06:00:00Z');

describe('spotText', () => {
  it('경과일은 시작일을 1일째로 센다', () => {
    expect(elapsedDays('2026-11-10', TODAY)).toBe(9);
  });

  it('오늘은 브라우저 시간대가 아니라 한국 시간 날짜로 센다', () => {
    // UTC로는 11-17이지만 한국 시간 11-18 01:00
    expect(elapsedDays('2026-11-10', new Date('2026-11-17T16:00:00Z'))).toBe(9);
    // UTC로는 11-17 14:59, 한국 시간 11-17 23:59(아직 전날)
    expect(elapsedDays('2026-11-10', new Date('2026-11-17T14:59:00Z'))).toBe(8);
  });

  it('성과 기간: 노출 중은 오늘까지와 며칠째, 종료는 두 날짜', () => {
    expect(performancePeriodText(spot('active'), TODAY)).toBe('11월 10일 - 오늘 (09일째)');
    expect(performancePeriodText(spot('ended'), TODAY)).toBe('11월 10일 - 11월 30일');
  });

  it('등록 정보 노출 기간: 노출 중이면 남은 일수를 붙인다', () => {
    expect(registeredPeriodText(spot('active'), TODAY)).toBe(
      '2026.11.10 00:00 - 11.30 23:59 (12일 남음)',
    );
    expect(registeredPeriodText(spot('scheduled'), TODAY)).toBe('2026.11.10 00:00 - 11.30 23:59');
  });

  it('비율은 소수점 첫째 자리, 0.1% 미만이면 둘째 자리(기능명세 9.4.13 로직 2)', () => {
    expect(ratioText(128, 12480)).toBe('1.0%');
    expect(ratioText(342, 12480)).toBe('2.7%');
    expect(ratioText(4, 12480)).toBe('0.03%');
    expect(ratioText(0, 12480)).toBe('0.0%');
    expect(ratioText(0, 0)).toBe('0.0%');
  });

  it('하루평균은 정수로 반올림하고 천 단위 쉼표', () => {
    expect(dailyAverage(12480, 9)).toBe('1,387');
  });
});
