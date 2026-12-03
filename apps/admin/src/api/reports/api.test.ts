import { ApiError } from '@app/api-core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getPendingReportCount,
  getReportDetail,
  getReports,
  processReport,
  unhideReport,
} from './api';
import { AutoClosedError, type ReportsParams } from './types';

// HTTP 경계(fetch)만 흉내 냄. 실제 요청 도구가 envelope 해제·스키마 검사·오류 변환을 거침
// respond(경로)는 성공 data를 돌려주거나, ApiError를 던지면 그 상태·코드의 실패 envelope로 응답
type Call = {
  path: string;
  options: { searchParams: Record<string, string>; method: string; json?: unknown };
};
const API_PREFIX = '/api/';
const calls: Call[] = [];
const respond = vi.hoisted(() => vi.fn<(path: string) => unknown>());
vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
  const request = input instanceof Request ? input : new Request(input, init);
  const url = new URL(request.url);
  const body = await request.text();
  calls.push({
    path: url.pathname.slice(API_PREFIX.length),
    options: {
      searchParams: Object.fromEntries(url.searchParams),
      method: request.method.toLowerCase(),
      ...(body ? { json: JSON.parse(body) as unknown } : {}),
    },
  });
  try {
    const data = await respond(url.pathname.slice(API_PREFIX.length));
    return Response.json({ success: true, data, error: null });
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    return Response.json(
      {
        success: false,
        data: null,
        error: { code: error.code, message: error.message, detail: null },
      },
      { status: error.status ?? 500 },
    );
  }
});

afterEach(() => {
  calls.length = 0;
  respond.mockReset();
});

const PARAMS: ReportsParams = {
  tab: 'actioned',
  target: 'comment',
  reason: 'privacy',
  result: 'hidden',
  q: '야르렁',
  sort: 'oldest',
  page: 2,
  size: 8,
};

const summary = (overrides: Record<string, unknown>) => ({
  reportNo: 1029,
  type: 'COMMENT',
  preview: { text: '너 진짜 별로다' },
  authorMemberId: 7,
  authorNickname: '야르렁',
  authorWithdrawn: false,
  bunchName: '빵순이들',
  reason: 'PERSONAL_INFORMATION',
  reportCount: 3,
  status: 'ACTIONED',
  latestReportedAt: '2026-11-01T03:00:00Z',
  deleted: false,
  ...overrides,
});

describe('getReports', () => {
  it('화면 조건을 서버 query로 바꾸고 처리 결과는 「조치」 탭에서만 보낸다', async () => {
    respond.mockReturnValue({ items: [], totalCount: 0, statusCounts: {}, page: 2, size: 8 });
    await getReports(PARAMS);
    expect(calls[0]?.options?.searchParams).toEqual({
      status: 'ACTIONED',
      type: 'COMMENT',
      reason: 'PERSONAL_INFORMATION',
      query: '야르렁',
      result: 'HIDDEN',
      sort: 'OLDEST',
      page: '2',
      size: '8',
    });

    await getReports({ ...PARAMS, tab: 'received', target: 'all', reason: 'all', q: '' });
    expect(calls[1]?.options?.searchParams).toEqual({
      status: 'RECEIVED',
      sort: 'OLDEST',
      page: '2',
      size: '8',
    });
  });

  it('행을 화면 모양으로 바꾸고 빠진 탭 건수는 0으로 본다', async () => {
    respond.mockReturnValue({
      items: [
        summary({}),
        summary({
          reportNo: 1030,
          type: 'BUNDLE',
          preview: { bundleTitle: '성수 빵지순례', photoCount: 12 },
          authorMemberId: null,
          authorNickname: null,
        }),
        summary({ reportNo: 1031, type: 'BUNCH', preview: {} }),
        summary({
          reportNo: 1032,
          type: 'REPLY',
          preview: { text: '꺼져' },
          authorWithdrawn: true,
        }),
      ],
      totalCount: 17,
      statusCounts: { RECEIVED: 5, ACTIONED: 12 },
      page: 1,
      size: 8,
    });
    const result = await getReports(PARAMS);
    expect(result.items.map((row) => [row.id, row.preview, row.author])).toEqual([
      ['1029', '"너 진짜 별로다"', { nickname: '야르렁', id: '7' }],
      ['1030', '「성수 빵지순례」 사진 12장', null],
      ['1031', '-', null],
      // 탈퇴해도 회원 ID는 남음(목록은 「탈퇴한 회원 {ID}」)
      ['1032', '"꺼져"', { nickname: null, id: '7' }],
    ]);
    expect(result.items[0]).toMatchObject({
      latestReason: 'privacy',
      status: 'actioned',
      target: 'comment',
    });
    expect(result.tabCounts).toEqual({ received: 5, reviewing: 0, actioned: 12, dismissed: 0 });
    expect(result.pageCount).toBe(3);
  });
});

const entry = (reportNo: number, reportedAt: string) => ({
  reportNo,
  reason: 'SPAM',
  detail: '광고예요',
  reporterBunchName: '동네친구',
  reporterNickname: '민수',
  reporterWithdrawn: false,
  reportedAt,
  status: 'REVIEWING',
});

const detailBase = {
  reportNo: 1029,
  status: 'REVIEWING',
  reportCount: 2,
  receivedCount: 0,
  unhandledCount: 2,
  deleted: false,
  latestReport: entry(1029, '2026-11-02T00:00:00Z'),
  actions: [],
  suspensionCount: 1,
};

describe('getReportDetail', () => {
  it('번들 신고는 신고 내역·일괄 처리 건수를 함께 받아 최신순으로 합친다', async () => {
    respond.mockImplementation((path) => {
      if (path.endsWith('/history')) {
        return {
          reports: [entry(1028, '2026-11-01T00:00:00Z'), entry(1029, '2026-11-02T00:00:00Z')],
        };
      }
      if (path.endsWith('/suspension-preview')) return { bulkCount: 4 };
      return {
        ...detailBase,
        type: 'BUNDLE',
        bundle: {
          title: '성수 빵지순례',
          bunchName: '빵순이들',
          publishedAt: '2026-10-30T00:00:00Z',
          participantNicknames: ['야르렁'],
          photoCount: 6,
          thumbnailUrls: ['https://img.test/1.jpg'],
          hidden: false,
          suspension: {
            period: 'DAYS_7',
            startedAt: '2026-11-01T00:00:00Z',
            endsAt: '2026-11-08T14:59:59Z',
          },
        },
      };
    });
    const detail = await getReportDetail('1029');
    if (detail.target !== 'bundle') throw new Error('번들 상세가 아님');
    expect(detail.reports.map((report) => report.id)).toEqual(['1029', '1028']);
    expect(detail.pendingRelatedCount).toBe(4);
    expect(detail.bunch).toMatchObject({
      id: null,
      name: '빵순이들',
      suspended: { endAt: '2026-11-08T14:59:59Z' },
      suspensionCount: 1,
    });
    expect(detail.bundle).toMatchObject({
      photoCount: 6,
      thumbnailUrls: ['https://img.test/1.jpg'],
      deleted: false,
    });
  });

  it('댓글·답글 신고는 부모·신고된 글을 나누고 자동 처리 사유를 찾는다(자동 처리된 신고는 일괄 처리 건수를 받지 않음)', async () => {
    const comment = (overrides: Record<string, unknown>) => ({
      type: 'COMMENT',
      authorMemberId: 3,
      authorNickname: '민수',
      authorWithdrawn: false,
      bunchName: '빵순이들',
      createdAt: '2026-11-01T00:00:00Z',
      content: '댓글',
      reported: false,
      deleted: false,
      hidden: false,
      ...overrides,
    });
    respond.mockImplementation((path) => {
      if (path.endsWith('/history')) return { reports: [entry(1029, '2026-11-02T00:00:00Z')] };
      return {
        ...detailBase,
        type: 'REPLY',
        status: 'ACTIONED',
        actions: [
          { action: 'AUTHOR_WITHDRAWN', createdAt: '2026-11-03T00:00:00Z' },
          { action: 'HIDE', reason: 'SPAM', createdAt: '2026-11-02T00:00:00Z' },
        ],
        comment: {
          bundle: {
            title: '성수 빵지순례',
            bunchName: '빵순이들',
            publishedAt: '2026-10-30T00:00:00Z',
          },
          comments: [
            comment({}),
            comment({
              type: 'REPLY',
              authorMemberId: 9,
              authorWithdrawn: true,
              content: '답글',
              reported: true,
              hidden: true,
            }),
          ],
          otherReplyCount: 2,
        },
      };
    });
    const detail = await getReportDetail('1029');
    if (detail.target !== 'reply') throw new Error('답글 상세가 아님');
    expect(calls.some((call) => call.path.endsWith('/suspension-preview'))).toBe(false);
    expect(detail.parent?.content).toBe('댓글');
    expect(detail.reported).toMatchObject({ authorNickname: null, authorId: '9', content: '답글' });
    expect(detail.autoClosed).toBe('author_withdrawn');
    expect(detail.result).toBe('auto');
    expect(detail.history).toEqual([
      { at: '2026-11-03T00:00:00Z', type: '작성자 탈퇴', detail: '자동 처리' },
      { at: '2026-11-02T00:00:00Z', type: '숨김', detail: '스팸' },
    ]);
  });
});

const conflict = new ApiError({
  message: '이미 처리',
  category: 'server',
  status: 409,
  code: 'ADMIN_002',
});

describe('processReport', () => {
  it('처리 방법을 서버 값으로 보내고 이용 정지는 기간을, 메모는 앞뒤 공백을 빼고 빈 메모는 보내지 않는다', async () => {
    respond.mockReturnValue(null);
    await processReport('1029', { action: 'suspend', period: 30, memo: '  반복 광고 ' });
    await processReport('1029', { action: 'dismiss', memo: '  ' });
    expect(calls.map((call) => call.options?.json)).toEqual([
      { action: 'SUSPEND', memo: '반복 광고', period: 'DAYS_30' },
      { action: 'DISMISS' },
    ]);
  });

  it('이미 처리된 신고(409 ADMIN_002)면 상세를 다시 받아 자동 처리 사유로 알린다(번치 신고의 작성자 삭제는 번치 삭제)', async () => {
    respond.mockImplementation((path) => {
      if (path.endsWith('/actions')) throw conflict;
      return {
        ...detailBase,
        type: 'BUNCH',
        actions: [{ action: 'AUTHOR_DELETED', createdAt: '2026-11-03T00:00:00Z' }],
        bunch: { name: '광고번치24', createdAt: '2026-01-01T00:00:00Z' },
      };
    });
    const error: unknown = await processReport('1029', { action: 'dismiss', memo: '' }).catch(
      (caught: unknown) => caught,
    );
    expect(error).toBeInstanceOf(AutoClosedError);
    expect((error as AutoClosedError).reason).toBe('bunch_deleted');
  });

  it('자동 처리 사유를 찾지 못하면 원래 오류를 그대로 던진다', async () => {
    respond.mockImplementation((path) => {
      if (path.endsWith('/actions')) throw conflict;
      return {
        ...detailBase,
        type: 'BUNCH',
        bunch: { name: '광고번치24', createdAt: '2026-01-01T00:00:00Z' },
      };
    });
    await expect(processReport('1029', { action: 'dismiss', memo: '' })).rejects.toMatchObject({
      status: 409,
      code: 'ADMIN_002',
    });
  });

  it('사유를 찾으려고 다시 받다가 실패하면 원래 409를 던진다', async () => {
    respond.mockImplementation((path) => {
      if (path.endsWith('/actions')) throw conflict;
      throw new ApiError({ message: '서버 오류', category: 'server', status: 500 });
    });
    await expect(processReport('1029', { action: 'hide', memo: '' })).rejects.toMatchObject({
      status: 409,
      code: 'ADMIN_002',
    });
  });
});

describe('그 밖의 요청', () => {
  it('「접수」 건수와 숨김 해제 경로', async () => {
    respond.mockImplementation((path) => (path.endsWith('/pending-count') ? { count: 7 } : null));
    await expect(getPendingReportCount()).resolves.toBe(7);
    await unhideReport('1029');
    expect(calls.at(-1)).toMatchObject({
      path: 'v1/admin/reports/1029/unhide',
      options: { method: 'post' },
    });
  });
});

describe('getReportDetail 예외', () => {
  it('일괄 처리 건수 요청이 실패해도 상세는 열고 0건으로 본다', async () => {
    respond.mockImplementation((path) => {
      if (path.endsWith('/history')) return { reports: [] };
      if (path.endsWith('/suspension-preview')) {
        throw new ApiError({
          message: '대상 없음',
          category: 'server',
          status: 409,
          code: 'ADMIN_002',
        });
      }
      return {
        ...detailBase,
        type: 'BUNCH',
        bunch: { name: '광고번치24', visibility: 'PRIVATE', createdAt: '2026-01-01T00:00:00Z' },
      };
    });
    const detail = await getReportDetail('1029');
    if (detail.target !== 'bunch') throw new Error('번치 상세가 아님');
    expect(detail.pendingRelatedCount).toBe(0);
    expect(detail.bunch).toMatchObject({
      name: '광고번치24',
      visibility: 'private',
      intro: null,
      memberCount: 0,
      suspensionCount: 1,
    });
  });

  it('처리가 끝난 신고는 일괄 처리 건수를 받지 않는다', async () => {
    respond.mockImplementation((path) =>
      path.endsWith('/history')
        ? { reports: [] }
        : {
            ...detailBase,
            type: 'BUNCH',
            status: 'DISMISSED',
            bunch: { createdAt: '2026-01-01T00:00:00Z' },
          },
    );
    await getReportDetail('1029');
    expect(calls.some((call) => call.path.endsWith('/suspension-preview'))).toBe(false);
  });

  it('유형에 맞는 대상 정보가 없으면 계약 위반으로 던진다', async () => {
    respond.mockImplementation((path) =>
      path.endsWith('/history') ? { reports: [] } : { ...detailBase, type: 'BUNDLE' },
    );
    await expect(getReportDetail('1029')).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
  });
});

describe('백엔드 답변 반영(2026-12-03)', () => {
  it('댓글·답글 신고도 처리할 수 있으면 일괄 처리 건수를 받는다', async () => {
    respond.mockImplementation((path) => {
      if (path.endsWith('/history')) return { reports: [] };
      if (path.endsWith('/suspension-preview')) return { bulkCount: 3 };
      return {
        ...detailBase,
        type: 'COMMENT',
        comment: {
          bundle: { publishedAt: '2026-10-30T00:00:00Z' },
          comments: [
            {
              type: 'COMMENT',
              authorWithdrawn: false,
              createdAt: '2026-11-01T00:00:00Z',
              reported: true,
              deleted: false,
              hidden: false,
            },
          ],
        },
      };
    });
    const detail = await getReportDetail('1029');
    expect(detail.pendingRelatedCount).toBe(3);
  });

  it('번치 신고의 작성자 삭제는 「번치 삭제」 자동 처리로 그린다', async () => {
    respond.mockImplementation((path) =>
      path.endsWith('/history')
        ? { reports: [] }
        : {
            ...detailBase,
            type: 'BUNCH',
            status: 'ACTIONED',
            deleted: true,
            actions: [{ action: 'AUTHOR_DELETED', createdAt: '2026-11-03T00:00:00Z' }],
            bunch: { name: '광고번치24', createdAt: '2026-01-01T00:00:00Z' },
          },
    );
    const detail = await getReportDetail('1029');
    expect(detail.autoClosed).toBe('bunch_deleted');
    expect(detail.history).toEqual([
      { at: '2026-11-03T00:00:00Z', type: '번치 삭제', detail: '자동 처리' },
    ]);
  });
});
