// TODO(API 연결 전 임시, #649): 회원 API가 나오면 요청 함수 본문만 실제 요청으로 교체(members.spec.md 「임시 동작」)
import { suspensionEndDate } from '@/lib/date';

// 요청·응답 모양(서버 계약). 화면 문구·색은 features/members/model.ts
// 값 이름은 API가 나오면 서버 코드에 맞춤(members.spec.md 「API 계약」)
export const REPORT_STATUSES = ['received', 'reviewing', 'actioned', 'dismissed'] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const REPORT_REASONS = ['spam', 'inappropriate', 'harassment', 'privacy', 'etc'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export type MemberStatus = 'active' | 'suspended' | 'withdrawn';
export type SignupProvider = 'kakao' | 'google' | 'apple';
export type ReportTarget = 'bundle' | 'comment' | 'reply' | 'bunch';
export type BunchRole = 'owner' | 'admin' | 'member';
/** 정지 기간: 7일·30일·영구 */
export type SuspensionPeriod = 7 | 30 | 'permanent';

/** 목록 한 줄(회원 한 명당 한 줄, 9.2.3 로직 2) */
export type MemberRow = {
  id: string;
  nickname: string;
  /** 최근 신고 접수 일시(ISO) */
  receivedAt: string;
  /** 소속 번치 이름, 첫 항목이 신고된 번치 */
  bunchNames: string[];
  memberStatus: MemberStatus;
  /** 가장 최근 신고의 사유 */
  latestReason: ReportReason;
  /** 중복 포함 신고 건수 */
  reportCount: number;
  status: ReportStatus;
};

export type ReportItem = {
  id: string;
  reportedAt: string;
  target: ReportTarget;
  /** 신고 접수 때 저장한 콘텐츠 내용 */
  content: string;
  /** 원본이 그사이 삭제됨 */
  contentDeleted: boolean;
  reason: ReportReason;
  /** 신고가 접수된(신고자가 속한) 번치 */
  reporterBunch: string;
  reporterNickname: string;
  status: ReportStatus;
  /** 조치된 신고의 조치 일시·내용 */
  action?: { at: string; label: string } | undefined;
};

export type HistoryItem = { at: string; type: string; detail: string };

export type Suspension = {
  startAt: string;
  /** 영구면 null */
  endAt: string | null;
  days: number | null;
  reason: ReportReason;
};

export type MemberDetail = {
  id: string;
  nickname: string;
  profileImageUrl?: string | undefined;
  memberStatus: MemberStatus;
  provider: SignupProvider;
  /** 지금 정지 중일 때의 정지 정보 */
  suspension: Suspension | null;
  /** 정지 이력 여부(「이용 정지 이력 없음」 표시용) */
  hasSuspensionHistory: boolean;
  bunches: { name: string; role: BunchRole }[];
  /** 최신순 신고 목록 */
  reports: ReportItem[];
  /** 같은 번치가 같은 대상을 다시 신고한 건수(9.2.5 로직 3) */
  duplicateCount: number;
  /** 최신순 처리 이력 */
  history: HistoryItem[];
};

export type MembersParams = {
  tab: ReportStatus;
  reason: ReportReason | 'all';
  q: string;
  sort: 'latest' | 'oldest';
  page: number;
  /** 한 페이지 행 수(창 높이에 맞춰 계산) */
  size: number;
};

export type MembersResult = {
  items: MemberRow[];
  total: number;
  pageCount: number;
  /** 지금 신고 사유·검색어 조건에서의 탭별 건수 */
  tabCounts: Record<ReportStatus, number>;
};

export type SuspendInput = { period: SuspensionPeriod; reason: ReportReason; memo: string };

// 처리 이력 내용은 서버가 문장으로 준다고 보고 임시 데이터에서만 씀(화면 문구 REPORT_REASON_LABEL과 같은 값)
const FAKE_REASON_TEXT: Record<ReportReason, string> = {
  spam: '스팸',
  inappropriate: '음란・부적절한 내용',
  harassment: '괴롭힘・욕설',
  privacy: '개인정보 노출',
  etc: '기타',
};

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
    detail: FAKE_REASON_TEXT[input.reason],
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
