import { describe, expect, it } from 'vitest';
import {
  clearPastDates,
  EMPTY_SPOT_FORM,
  formToInput,
  isValidLink,
  quickPeriod,
  registerConfirmText,
  spotToForm,
} from './spotForm';

const day = (y: number, m: number, d: number) => new Date(y, m - 1, d);

describe('spotForm', () => {
  it('저장된 날짜를 폼에 채웠다가 그대로 보내면 같은 날짜(시간대 변환 없음)', () => {
    const values = spotToForm({
      id: '0012',
      name: '',
      intro: '',
      locationGuide: '',
      thumbnailUrl: null,
      status: 'scheduled',
      startDate: '2026-12-31',
      endDate: '2027-01-13',
      pickCount: null,
      hiddenCount: null,
      createdAt: '2026-12-01T00:00:00Z',
      tags: [],
      place: null,
      linkUrl: null,
      metrics: null,
      history: [],
    });
    expect(formToInput(values)).toMatchObject({ startDate: '2026-12-31', endDate: '2027-01-13' });
  });

  it('빠른 선택은 오늘을 1일째로 7×N일째가 종료일(기능명세 9.4.9 로직 2)', () => {
    const { start, end } = quickPeriod(2, new Date(2026, 10, 25, 15, 30));
    expect(start).toEqual(day(2026, 11, 25));
    expect(end).toEqual(day(2026, 12, 8));
  });

  it('연결 링크는 비었거나 http(s) 주소만 통과', () => {
    expect(isValidLink('')).toBe(true);
    expect(isValidLink('https://flody.studio/oneday')).toBe(true);
    expect(isValidLink('flody.studio')).toBe(false);
    // 기능명세 9.4.8: https://가 아니면 막음
    expect(isValidLink('http://flody.studio/oneday')).toBe(false);
    expect(isValidLink('javascript:alert(1)')).toBe(false);
    expect(isValidLink('https://localhost')).toBe(false);
  });

  it('보낼 때 날짜는 YYYY-MM-DD, 사진은 새로 고른 파일만 보내고 지웠는지 알린다', () => {
    const values = { ...EMPTY_SPOT_FORM, start: day(2026, 11, 25), end: day(2026, 12, 8) };
    expect(formToInput(values)).toMatchObject({
      startDate: '2026-11-25',
      endDate: '2026-12-08',
      photoFile: null,
      hasPhoto: false,
    });

    const file = new File(['x'], 'a.png', { type: 'image/png' });
    expect(formToInput({ ...values, photoUrl: 'data:x', photoFile: file })).toMatchObject({
      photoFile: file,
      hasPhoto: true,
    });
    // 저장된 사진을 그대로 두면 파일 없이 사진 있음
    expect(formToInput({ ...values, photoUrl: 'https://photo' })).toMatchObject({
      photoFile: null,
      hasPhoto: true,
    });
  });

  it('이어 쓰는 임시 저장은 오늘보다 앞선 날짜만 비운다', () => {
    const today = new Date(2026, 11, 3, 15, 0);
    const values = { ...EMPTY_SPOT_FORM, start: day(2026, 12, 1), end: day(2026, 12, 7) };
    expect(clearPastDates(values, today)).toMatchObject({ start: null, end: day(2026, 12, 7) });
    expect(clearPastDates({ ...values, end: day(2026, 12, 2) }, today)).toMatchObject({
      start: null,
      end: null,
    });
    expect(clearPastDates({ ...values, start: day(2026, 12, 3) }, today).start).toEqual(
      day(2026, 12, 3),
    );
  });

  it('등록 확인 설명은 같은 해면 종료일 연도를 뺌(기능명세 9.4.12 예시)', () => {
    expect(registerConfirmText(day(2026, 11, 20), day(2026, 12, 3))).toBe(
      '2026.11.20 (금) 00:00부터 12.03 (목) 23:59까지 피드에 노출돼요. 노출 중에도 수정할 수 있어요.',
    );
  });
});
