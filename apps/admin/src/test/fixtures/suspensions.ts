// 정지 대상(회원·번치) API 서버 모양 응답 픽스처(schemas.ts 기준). 화면 테스트가 fetch 흉내 응답으로 씀
// 날짜는 정오(UTC)라 어느 시간대에서도 같은 날. 로직 없이 기본값에 덮어쓰기만 함

import type { z } from 'zod';
import type {
  bunchDetailSchema,
  memberDetailSchema,
  receivedReportListSchema,
  receivedReportSchema,
  suspendedBunchSchema,
  suspendedMemberSchema,
} from '@/api/suspensions/schemas';

type ServerMember = z.input<typeof suspendedMemberSchema>;
type ServerBunch = z.input<typeof suspendedBunchSchema>;
type ServerMemberDetail = z.input<typeof memberDetailSchema>;
type ServerBunchDetail = z.input<typeof bunchDetailSchema>;
type ServerReceivedReport = z.input<typeof receivedReportSchema>;
type ServerReceivedReportList = z.input<typeof receivedReportListSchema>;
type TabCounts = { members: number; bunches: number };

const SUSPENSION = {
  startedAt: '2026-11-01T12:00:00Z',
  endsAt: '2026-11-30T12:00:00Z',
  period: 'DAYS_30',
  reason: 'HARASSMENT',
} as const;
const RELEASED_AT = '2026-11-10T12:00:00Z';
const REPORT_COUNTS = { total: 3, actioned: 1, dismissed: 1, duplicate: 0, selfDeleted: 0 };

/** 정지 회원 목록 한 행(`AdminSuspendedMember`). 기본값은 30일 정지 중 */
export const serverMember = (
  memberId: number,
  nickname: string,
  overrides: Partial<ServerMember> = {},
): ServerMember => ({
  memberId,
  nickname,
  bunchName: '빵순이들',
  otherBunchCount: 0,
  accountStatus: 'SUSPENDED',
  ...SUSPENSION,
  ...overrides,
});

/** 정지가 해제된 회원 한 행 */
export const releasedMember = (
  memberId: number,
  nickname: string,
  overrides: Partial<ServerMember> = {},
) =>
  serverMember(memberId, nickname, {
    accountStatus: 'NORMAL',
    releasedAt: RELEASED_AT,
    ...overrides,
  });

/** 정지 회원 목록 응답. 탭 건수는 탭 건수 요청(1행)에서만 화면이 씀 */
export const memberList = (
  items: ServerMember[],
  totalCount = items.length,
  tabCounts: TabCounts = { members: totalCount, bunches: 0 },
) => ({ items, totalCount, tabCounts, page: 1, size: 8 });

/** 정지 번치 목록 한 행(`AdminSuspendedBunch`). 기본값은 30일 정지 중 */
export const serverBunch = (
  bunchId: number,
  name: string,
  overrides: Partial<ServerBunch> = {},
): ServerBunch => ({
  bunchId,
  name,
  adminNickname: '야르렁',
  status: 'SUSPENDED',
  deleted: false,
  ...SUSPENSION,
  reason: 'SPAM',
  ...overrides,
});

/** 정지가 해제된 번치 한 행 */
export const releasedBunch = (bunchId: number, name: string) =>
  serverBunch(bunchId, name, { status: 'NORMAL', releasedAt: RELEASED_AT });

/** 정지 번치 목록 응답 */
export const bunchList = (items: ServerBunch[], totalCount = items.length) => ({
  items,
  totalCount,
  tabCounts: { members: 0, bunches: totalCount },
  page: 1,
  size: 8,
});

/** 회원 상세(`AdminMemberDetailResponse`). 기본값은 정지 중 */
export const memberDetail = (
  memberId: number,
  nickname: string,
  overrides: Partial<ServerMemberDetail> = {},
): ServerMemberDetail => ({
  memberId,
  nickname,
  provider: 'KAKAO',
  accountStatus: 'SUSPENDED',
  lastSuspension: SUSPENSION,
  suspensionCount: 1,
  reportCounts: REPORT_COUNTS,
  bunches: [{ bunchId: 2041, name: '빵순이들', role: 'OWNER' }],
  latestReport: null,
  history: [],
  ...overrides,
});

/** 정지가 관리자 해제로 끝난 회원 상세 */
export const releasedMemberDetail = (memberId: number, nickname: string) =>
  memberDetail(memberId, nickname, {
    accountStatus: 'NORMAL',
    lastSuspension: { ...SUSPENSION, releasedAt: RELEASED_AT, releaseType: 'ADMIN' },
  });

/** 번치 상세(`AdminBunchDetailResponse`). 기본값은 번들 누적 신고 3회로 정지 중 */
export const bunchDetail = (
  bunchId: number,
  name: string,
  overrides: Partial<ServerBunchDetail> = {},
): ServerBunchDetail => ({
  bunchId,
  name,
  createdAt: '2026-03-12T12:00:00Z',
  status: 'SUSPENDED',
  deleted: false,
  adminNickname: '야르렁',
  memberCount: 5,
  lastSuspension: { ...SUSPENSION, reason: 'SPAM', cumulativeCount: 3 },
  suspensionCount: 1,
  reportCounts: REPORT_COUNTS,
  latestReport: null,
  history: [],
  ...overrides,
});

/** 받은 신고 한 건(`AdminReceivedReport`). 기본값은 검토 중인 댓글 신고 */
export const receivedReport = (
  reportNo: number,
  overrides: Partial<ServerReceivedReport> = {},
): ServerReceivedReport => ({
  reportNo,
  type: 'COMMENT',
  status: 'REVIEWING',
  content: '"그 번치 사람들 다 이상함"',
  reason: 'HARASSMENT',
  reporterBunchName: '성수러버',
  reporterNickname: '수아',
  reporterWithdrawn: false,
  reportedAt: '2026-11-01T12:00:00Z',
  ...overrides,
});

/** 받은 신고 내역 응답. 상태별 건수는 따로 안 주면 전부 검토 중. 번치 번들 신고 내역이면 번치 요약(bunch) */
export const receivedReportList = (
  items: ServerReceivedReport[],
  {
    statusCounts = { REVIEWING: items.length },
    nextCursor = null,
    bunch,
  }: Partial<Pick<ServerReceivedReportList, 'statusCounts' | 'nextCursor' | 'bunch'>> = {},
): ServerReceivedReportList => ({
  items,
  totalCount: items.length,
  statusCounts,
  nextCursor,
  ...(bunch === undefined ? {} : { bunch }),
});
