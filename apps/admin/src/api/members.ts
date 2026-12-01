// TODO(API 연결 전 임시, #649): 회원 API가 나오면 요청 함수 본문만 실제 요청으로 교체(members.spec.md 「임시 동작」)
import { suspensionEndDate } from '@/features/members/lib/format';
import {
  REPORT_REASON_LABEL,
  type BunchRole,
  type HistoryItem,
  type MemberDetail,
  type MemberRow,
  type ReportItem,
  type ReportReason,
  type ReportStatus,
  type SignupProvider,
  type MembersParams,
  type MembersResult,
  type SuspendInput,
} from '@/features/members/model';

const FAKE_DELAY_MS = 400;
// 조회는 signal로 끊을 수 있게(실제 요청과 같은 시그니처)
const wait = (signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, FAKE_DELAY_MS);
    signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(new DOMException('요청 취소', 'AbortError'));
    });
  });

type FakeMember = MemberDetail & { status: ReportStatus };

const NICKNAMES = [
  '빵돌이',
  '하람',
  '경진',
  '지아',
  '은우',
  '민수',
  '소희',
  '야르르',
  '도윤',
  '서연',
  '하준',
  '지우',
  '예린',
  '시우',
  '유나',
  '건우',
  '다은',
  '현우',
  '수아',
  '태오',
];
const BUNCHES = ['퇴근런클럽', '빵순이들', '여행가조', '주말산책', '성수 빵지순례'];
const REASONS: ReportReason[] = [
  'spam',
  'spam',
  'harassment',
  'etc',
  'harassment',
  'privacy',
  'harassment',
  'inappropriate',
];
const STATUSES: ReportStatus[] = [
  'received',
  'received',
  'received',
  'reviewing',
  'actioned',
  'received',
  'dismissed',
  'received',
];
const PROVIDERS: SignupProvider[] = ['apple', 'kakao', 'google'];

const createReports = (index: number, status: ReportStatus, reason: ReportReason) => {
  const count = (index % 3) + 1 + (index === 2 ? 1 : 0);
  const latest = new Date(2026, 10, 1, 15, 30);
  latest.setHours(latest.getHours() - index * 21);
  return Array.from({ length: count }, (_, reportIndex): ReportItem => {
    const reportedAt = new Date(latest);
    reportedAt.setDate(reportedAt.getDate() - reportIndex * 2);
    const reportStatus: ReportStatus = reportIndex === 0 ? status : 'actioned';
    return {
      id: `r-${index}-${reportIndex}`,
      reportedAt: reportedAt.toISOString(),
      target: reportIndex % 2 === 0 ? 'reply' : 'comment',
      content: reportIndex === 0 ? '"너네 번치 다 알바지?"' : '"이런 걸 번들이라고 올리냐"',
      contentDeleted: index === 4 && reportIndex === 0,
      reason: reportIndex === 0 ? reason : 'harassment',
      reporterBunch: BUNCHES[(index + reportIndex) % BUNCHES.length] ?? '여행가조',
      reporterNickname: NICKNAMES[(index + reportIndex + 3) % NICKNAMES.length] ?? '지아',
      status: reportStatus,
      action:
        reportStatus === 'actioned' ? { at: reportedAt.toISOString(), label: '숨김' } : undefined,
    };
  });
};

const createSeed = (): FakeMember[] =>
  NICKNAMES.map((nickname, index) => {
    const status = STATUSES[index % STATUSES.length] ?? 'received';
    const reports = createReports(index, status, REASONS[index % REASONS.length] ?? 'etc');
    const bunchCount = index % 5 === 4 ? 0 : (index % 3) + 1;
    const bunches = BUNCHES.slice(index % 2, (index % 2) + bunchCount).map(
      (name, bunchIndex): { name: string; role: BunchRole } => ({
        name,
        role: bunchIndex === 1 ? 'admin' : 'member',
      }),
    );
    const history: HistoryItem[] = reports.flatMap((item) =>
      item.action
        ? [{ at: item.action.at, type: '신고 조치', detail: '댓글 숨김(괴롭힘・욕설)' }]
        : [],
    );
    const suspended = status === 'actioned' && index % 2 === 0;
    return {
      id: `u_${10300 + index}`,
      nickname,
      memberStatus: index === 1 ? 'withdrawn' : suspended ? 'suspended' : 'active',
      provider: PROVIDERS[index % PROVIDERS.length] ?? 'apple',
      suspension: suspended
        ? {
            startAt: new Date(2026, 10, 1, 10, 0).toISOString(),
            endAt: suspensionEndDate(new Date(2026, 10, 1), 30).toISOString(),
            days: 30,
            reason: 'harassment',
          }
        : null,
      hasSuspensionHistory: suspended,
      bunches,
      reports,
      duplicateCount: index === 2 ? 1 : 0,
      history,
      status,
    };
  });

let members = createSeed();

/** 테스트마다 처음 데이터로 되돌림 */
export const resetFakeMembers = () => {
  members = createSeed();
};

const findMember = (id: string) => {
  const member = members.find((item) => item.id === id);
  if (!member) throw new Error(`회원 없음: ${id}`);
  return member;
};

// 최근 신고가 접수된 번치를 맨 앞으로, 나머지는 소속 순서 유지(MemberRow.bunchNames 계약)
const reportedBunchFirst = (names: string[], reported: string | undefined) =>
  reported !== undefined && names.includes(reported)
    ? [reported, ...names.filter((name) => name !== reported)]
    : names;

const toRow = (member: FakeMember): MemberRow => {
  const latest = member.reports[0];
  return {
    id: member.id,
    nickname: member.nickname,
    receivedAt: latest?.reportedAt ?? new Date(0).toISOString(),
    bunchNames: reportedBunchFirst(
      member.bunches.map((bunch) => bunch.name),
      latest?.reporterBunch,
    ),
    memberStatus: member.memberStatus,
    latestReason: latest?.reason ?? 'etc',
    reportCount: member.reports.length,
    status: member.status,
  };
};

export async function getMembers(
  params: MembersParams,
  signal?: AbortSignal,
): Promise<MembersResult> {
  await wait(signal);
  const query = params.q.trim();
  const filtered = members.filter(
    (member) =>
      (params.reason === 'all' || member.reports.some((item) => item.reason === params.reason)) &&
      (query === '' || member.nickname.includes(query)),
  );
  const tabCounts = { received: 0, reviewing: 0, actioned: 0, dismissed: 0 };
  for (const member of filtered) tabCounts[member.status] += 1;
  const rows = filtered
    .filter((member) => member.status === params.tab)
    .map(toRow)
    .sort((a, b) =>
      params.sort === 'latest'
        ? b.receivedAt.localeCompare(a.receivedAt)
        : a.receivedAt.localeCompare(b.receivedAt),
    );
  const start = (params.page - 1) * params.size;
  return {
    items: rows.slice(start, start + params.size),
    total: rows.length,
    pageCount: Math.max(1, Math.ceil(rows.length / params.size)),
    tabCounts,
  };
}

export async function getMemberDetail(id: string, signal?: AbortSignal): Promise<MemberDetail> {
  await wait(signal);
  return structuredClone(findMember(id));
}

export async function createSuspension(id: string, input: SuspendInput): Promise<void> {
  await wait();
  const member = findMember(id);
  const now = new Date();
  const days = input.period === 'permanent' ? null : input.period;
  member.memberStatus = 'suspended';
  member.hasSuspensionHistory = true;
  member.suspension = {
    startAt: now.toISOString(),
    endAt: days === null ? null : suspensionEndDate(now, days).toISOString(),
    days,
    reason: input.reason,
  };
  // 정지 뒤 이 회원의 신고는 「조치」(9.2.10 로직 3)
  member.status = 'actioned';
  member.reports = member.reports.map((item) =>
    item.status === 'actioned'
      ? item
      : { ...item, status: 'actioned', action: { at: now.toISOString(), label: '이용 정지' } },
  );
  member.history.unshift({
    at: now.toISOString(),
    type: days === null ? '영구 정지' : `이용 정지 ${days}일`,
    detail: REPORT_REASON_LABEL[input.reason],
  });
}

export async function removeSuspension(id: string): Promise<void> {
  await wait();
  const member = findMember(id);
  member.memberStatus = 'active';
  member.suspension = null;
  member.history.unshift({
    at: new Date().toISOString(),
    type: '이용 정지 해제',
    detail: '관리자 해제',
  });
}
