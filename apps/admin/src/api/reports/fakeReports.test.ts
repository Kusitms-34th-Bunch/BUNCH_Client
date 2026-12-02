import { beforeEach, describe, expect, it } from 'vitest';
import { getReportDetail, processReport, resetFakeReports } from './fakeReports';

beforeEach(() => {
  resetFakeReports();
});

describe('processReport(가짜)', () => {
  it('누적 정보가 없던 작성자도 숨김하면 0회부터 세고 내부 메모를 남긴다', async () => {
    // #R-1033: 야르렁의 댓글(시드 누적 정보 없음)
    const before = await getReportDetail('1033');
    expect(before.target).toBe('comment');
    expect(before.target !== 'bunch' && before.accumulation).toBeNull();

    await processReport('1033', { action: 'hide', memo: ' 반복 비하 ' });

    const after = await getReportDetail('1033');
    if (after.target === 'bunch') throw new Error('댓글 신고여야 함');
    expect(after.accumulation?.count).toBe(1);
    expect(after.accumulation?.recent[0]).toMatchObject({ action: 'hidden', memo: '반복 비하' });
  });
});
