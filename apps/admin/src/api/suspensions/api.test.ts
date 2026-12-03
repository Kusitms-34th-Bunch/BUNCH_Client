import { ApiError } from '@app/api-core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getBunchDetail,
  getMemberDetail,
  getBunchReports,
  getMemberReports,
  getMembers,
  getSuspensionCounts,
  removeBunchSuspension,
} from './api';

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

const listBody = (items: unknown[]) => ({
  items,
  totalCount: 17,
  tabCounts: { members: 17, bunches: 4 },
  page: 1,
  size: 8,
});

describe('목록', () => {
  it('조건을 서버 query로 바꾸고(검색어 50자·한 페이지 100행 한도) 행을 화면 모양으로 바꾼다', async () => {
    respond.mockReturnValue(
      listBody([
        {
          memberId: 10293,
          nickname: '야르렁',
          bunchName: '빵순이들',
          otherBunchCount: 2,
          accountStatus: 'SUSPENDED',
          startedAt: '2026-11-01T00:00:00Z',
          reason: 'HARASSMENT',
          period: 'DAYS_30',
          endsAt: '2026-12-01T14:59:59Z',
        },
        {
          memberId: 10300,
          otherBunchCount: 0,
          accountStatus: 'WITHDRAWN',
          startedAt: '2026-10-01T00:00:00Z',
          period: 'PERMANENT',
          releasedAt: '2026-11-01T00:00:00Z',
        },
      ]),
    );
    const result = await getMembers({
      status: 'suspended',
      q: `  ${'가'.repeat(60)}  `,
      sort: 'releaseSoon',
      page: 2,
      size: 120,
    });
    expect(calls[0]?.options?.searchParams).toEqual({
      status: 'SUSPENDED',
      sort: 'RELEASE_SOON',
      page: '2',
      size: '100',
      query: '가'.repeat(50),
    });
    expect(result.items).toEqual([
      {
        id: '10293',
        nickname: '야르렁',
        bunchName: '빵순이들',
        otherBunchCount: 2,
        memberStatus: 'suspended',
        suspension: {
          startAt: '2026-11-01T00:00:00Z',
          endAt: '2026-12-01T14:59:59Z',
          days: 30,
          reason: 'harassment',
        },
        releasedAt: null,
      },
      {
        id: '10300',
        nickname: null,
        bunchName: null,
        otherBunchCount: 0,
        memberStatus: 'withdrawn',
        suspension: { startAt: '2026-10-01T00:00:00Z', endAt: null, days: null, reason: null },
        releasedAt: '2026-11-01T00:00:00Z',
      },
    ]);
    expect(result.pageCount).toBe(1);
  });

  it('탭 건수는 목록 응답의 tabCounts를 1행만 받아 쓴다', async () => {
    respond.mockReturnValue(listBody([]));
    await expect(getSuspensionCounts('released')).resolves.toEqual({ members: 17, bunches: 4 });
    expect(calls[0]?.options?.searchParams).toEqual({ status: 'RELEASED', page: '1', size: '1' });
  });
});

const counts = { total: 7, actioned: 4, dismissed: 2, duplicate: 1, selfDeleted: 1 };
const receivedReport = {
  reportNo: 1029,
  type: 'COMMENT',
  status: 'ACTIONED',
  content: '"너 진짜 별로다"',
  reason: 'HARASSMENT',
  reporterBunchName: '동네친구',
  reporterWithdrawn: true,
  reportedAt: '2026-11-01T00:00:00Z',
  processedAt: '2026-11-02T00:00:00Z',
  result: 'SUSPENDED',
  period: 'DAYS_7',
};

describe('상세', () => {
  it('회원 상세: 해제된 마지막 정지·가입 방식·최근 신고·처리 이력을 화면 모양으로', async () => {
    respond.mockReturnValue({
      memberId: 10293,
      nickname: '야르렁',
      provider: 'KAKAO',
      accountStatus: 'NORMAL',
      lastSuspension: {
        startedAt: '2026-10-01T00:00:00Z',
        endsAt: '2026-10-08T14:59:59Z',
        period: 'DAYS_7',
        reason: 'SPAM',
        releasedAt: '2026-10-05T00:00:00Z',
        releaseType: 'ADMIN',
      },
      suspensionCount: 2,
      reportCounts: counts,
      bunches: [{ bunchId: 1, name: '빵순이들', role: 'CO_OWNER' }],
      latestReport: receivedReport,
      history: [
        { processedAt: '2026-10-01T00:00:00Z', type: 'SUSPEND', period: 'DAYS_7', reason: 'SPAM' },
        { processedAt: '2026-10-05T00:00:00Z', type: 'SUSPEND_RELEASE', releaseType: 'ADMIN' },
      ],
    });
    const detail = await getMemberDetail('10293');
    expect(detail).toMatchObject({
      provider: 'kakao',
      memberStatus: 'active',
      suspension: null,
      lastSuspension: { days: 7, reason: 'spam', releaseMethod: 'admin' },
      bunches: [{ name: '빵순이들', role: 'admin' }],
      reportCounts: counts,
      latestReport: { reporterNickname: null, action: { label: '이용 정지 7일' } },
    });
    expect(detail.history).toEqual([
      { at: '2026-10-05T00:00:00Z', type: '이용 정지 해제', detail: '관리자 해제' },
      { at: '2026-10-01T00:00:00Z', type: '이용 정지 7일', detail: '스팸' },
    ]);
  });

  it('번치 상세: 삭제된 번치는 이름·개설일 없이, 누적 횟수가 없으면 null', async () => {
    respond.mockReturnValue({
      bunchId: 2041,
      status: 'SUSPENDED',
      deleted: true,
      memberCount: 0,
      lastSuspension: { startedAt: '2026-11-01T00:00:00Z', period: 'PERMANENT' },
      suspensionCount: 1,
      reportCounts: counts,
      history: [],
    });
    const detail = await getBunchDetail('2041');
    expect(detail).toMatchObject({
      name: null,
      createdAt: null,
      deleted: true,
      bunchStatus: 'suspended',
      suspension: { days: null, reason: null },
      accumulatedCount: null,
      latestReport: null,
    });
  });
});

describe('받은 신고 내역·해제', () => {
  it('필터·커서를 서버 query로 보내고 빠진 상태 건수는 0으로 본다', async () => {
    respond.mockReturnValue({
      items: [receivedReport],
      totalCount: 60,
      statusCounts: { ACTIONED: 50, DISMISSED: 10 },
      nextCursor: 'abc',
    });
    const page = await getMemberReports('10293', { status: 'actioned', reason: 'privacy' }, 'xyz');
    expect(calls[0]?.options?.searchParams).toEqual({
      size: '50',
      status: 'ACTIONED',
      reason: 'PERSONAL_INFORMATION',
      cursor: 'xyz',
    });
    expect(page.statusCounts).toEqual({ received: 0, reviewing: 0, actioned: 50, dismissed: 10 });
    expect(page.nextCursor).toBe('abc');
    expect(page.items[0]).toMatchObject({ id: '1029', reportId: '1029', target: 'comment' });
  });

  it('번치 번들 신고 내역의 번치 요약을 화면 모양으로(삭제 여부는 서버 deleted 그대로)', async () => {
    respond.mockReturnValue({
      items: [],
      totalCount: 0,
      statusCounts: {},
      bunch: {
        bunchId: 3100,
        name: '퇴근런클럽',
        status: 'WITHDRAWN',
        deleted: false,
        adminNickname: null,
        memberCount: 4,
      },
    });
    const page = await getBunchReports('3100', { status: 'all', reason: 'all' }, null);
    expect(page.bunch).toEqual({
      id: '3100',
      name: '퇴근런클럽',
      deleted: false,
      bunchStatus: 'active',
      adminNickname: null,
      memberCount: 4,
    });
    respond.mockReturnValue({ items: [], totalCount: 0, statusCounts: {} });
    expect((await getMemberReports('1', { status: 'all', reason: 'all' }, null)).bunch).toBeNull();
  });

  it('정지 해제는 해당 경로로 POST', async () => {
    respond.mockReturnValue(null);
    await removeBunchSuspension('2041');
    expect(calls[0]).toMatchObject({
      path: 'v1/admin/bunches/2041/suspension/release',
      options: { method: 'post' },
    });
  });
});
