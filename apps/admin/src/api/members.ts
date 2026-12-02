// TODO(API 연결 전 임시, #661): 회원 API가 나오면 요청 함수 본문만 실제 요청으로 교체(members.spec.md 「임시 동작」)
import { suspensionEndDate } from '@/lib/date';
import type {
  BunchRole,
  HistoryItem,
  PastSuspension,
  ReportItem,
  ReportReason,
  ReportStatus,
  Suspension,
  SuspensionPeriod,
  SuspensionSort,
  SuspensionStatus,
} from './types';
import { FAKE_REASON_TEXT, filterAndSortSuspensions, paginate, wait } from './fake';

export type MemberStatus = 'active' | 'suspended' | 'withdrawn';
export type SignupProvider = 'kakao' | 'google' | 'apple';

/** 목록 한 줄(정지 이력이 있는 회원 한 명당 한 줄, 화면설계서 6-1) */
export type MemberRow = {
  id: string;
  /** 해제 뒤 탈퇴한 회원이면 null(화면은 「탈퇴한 회원」 + 회원 ID) */
  nickname: string | null;
  /** 소속 번치 이름 */
  bunchNames: string[];
  memberStatus: MemberStatus;
  /** 정지 중이면 지금 정지, 해제됐으면 마지막 정지 */
  suspension: Suspension;
  /** 해제됐으면 해제 일시(ISO), 정지 중이면 null */
  releasedAt: string | null;
};

export type MemberDetail = {
  id: string;
  /** 해제 뒤 탈퇴한 회원이면 null */
  nickname: string | null;
  profileImageUrl?: string | undefined;
  memberStatus: MemberStatus;
  provider: SignupProvider;
  /** 지금 정지 중일 때의 정지 정보 */
  suspension: Suspension | null;
  /** 해제된 마지막 정지(정지 중이면 null) */
  lastSuspension: PastSuspension | null;
  /** 지금까지 정지된 횟수 */
  suspensionCount: number;
  bunches: { name: string; role: BunchRole }[];
  /** 최신순 신고 목록 */
  reports: ReportItem[];
  /** 같은 번치가 같은 대상을 다시 신고한 건수 */
  duplicateCount: number;
  /** 신고받은 글을 스스로 삭제한 횟수(참고용) */
  selfDeletedCount: number;
  /** 최신순 처리 이력 */
  history: HistoryItem[];
};

export type MembersParams = {
  status: SuspensionStatus;
  q: string;
  sort: SuspensionSort;
  page: number;
  /** 한 페이지 행 수(창 높이에 맞춰 계산) */
  size: number;
};

export type MembersResult = {
  items: MemberRow[];
  total: number;
  pageCount: number;
};

export type SuspendInput = { period: SuspensionPeriod; reason: ReportReason; memo: string };

const NICKNAMES = [
  '야르렁',
  '광고왕',
  '수아',
  '은지',
  '도윤',
  '하준',
  '서연',
  '태오',
  '경진',
  '지아',
  '은우',
  '민수',
  '소희',
  '하람',
  '지우',
  '예린',
  '시우',
  '유나',
  '건우',
  '다은',
];
const BUNCHES = ['빵순이들', '성수러버', '광고번치24', '여행가조', '주말산책', '퇴근런클럽'];
const REASONS: ReportReason[] = ['harassment', 'spam', 'inappropriate', 'harassment', 'etc'];
const DAYS: (number | null)[] = [30, null, 7, 30, 7, 30];
const PROVIDERS: SignupProvider[] = ['kakao', 'google', 'apple'];
const REPORT_CONTENTS = ['"진짜 못생겼다ㅋㅋ 이런 걸 왜 올리냐"', '"그 번치 사람들 다 이상함"'];
// 앞 13명은 정지 중(여러 페이지 확인용), 나머지 7명은 해제됨, 마지막 한 명은 해제 뒤 탈퇴
const SUSPENDED_COUNT = 13;
const WITHDRAWN_INDEX = 19;

// 신고 조회 및 처리의 댓글·답글 신고 ID(가짜 데이터끼리 연결, 내용은 맞추지 않음)
const COMMENT_REPORT_IDS = ['1029', '1032', '1033', '1035', '1036', '1041'];

const createReports = (index: number, startAt: Date): ReportItem[] => {
  const count = (index % 4) + 2;
  return Array.from({ length: count }, (_, reportIndex): ReportItem => {
    const reportedAt = new Date(startAt);
    reportedAt.setHours(reportedAt.getHours() - reportIndex * 18 + (reportIndex === 0 ? 6 : 0));
    // 첫 신고는 정지 뒤 접수(검토 중), 나머지는 정지 때 함께 처리됐거나 기각
    const status: ReportStatus =
      reportIndex === 0 ? 'reviewing' : reportIndex === count - 1 ? 'dismissed' : 'actioned';
    return {
      id: `mr-${index}-${reportIndex}`,
      reportId: COMMENT_REPORT_IDS[(index + reportIndex) % COMMENT_REPORT_IDS.length] ?? '1029',
      reportedAt: reportedAt.toISOString(),
      target: reportIndex % 2 === 0 ? 'reply' : 'comment',
      content: REPORT_CONTENTS[reportIndex % REPORT_CONTENTS.length] ?? '',
      contentDeleted: false,
      reason: REASONS[(index + reportIndex) % REASONS.length] ?? 'etc',
      reporterBunch: BUNCHES[(index + reportIndex + 1) % BUNCHES.length] ?? '여행가조',
      reporterNickname: NICKNAMES[(index + reportIndex + 3) % NICKNAMES.length] ?? '지아',
      status,
      action:
        status === 'actioned'
          ? {
              at: startAt.toISOString(),
              label: reportIndex === 1 ? '숨김' : '정지 시 일괄 조치',
            }
          : undefined,
    };
  });
};

const suspensionOf = (index: number, startAt: Date): Suspension => {
  // 영구 정지(null)는 그대로 두고 칸이 없을 때만 30일
  const picked = DAYS[index % DAYS.length];
  const days = picked === undefined ? 30 : picked;
  return {
    startAt: startAt.toISOString(),
    endAt: days === null ? null : suspensionEndDate(startAt, days).toISOString(),
    days,
    reason: REASONS[index % REASONS.length] ?? 'etc',
  };
};

const suspendHistory = (suspension: Suspension): HistoryItem => ({
  at: suspension.startAt,
  type: suspension.days === null ? '영구 정지' : `이용 정지 ${suspension.days}일`,
  detail: FAKE_REASON_TEXT[suspension.reason],
});

const createSeed = (): MemberDetail[] =>
  NICKNAMES.map((nickname, index) => {
    const startAt = new Date(2026, 10, 1, 14, 20);
    startAt.setHours(startAt.getHours() - index * 31);
    const current = suspensionOf(index, startAt);
    const suspended = index < SUSPENDED_COUNT;
    const bunchCount = index % 5 === 4 ? 0 : (index % 2) + 1;
    const bunches = BUNCHES.slice(index % 3, (index % 3) + bunchCount).map(
      (name, bunchIndex): { name: string; role: BunchRole } => ({
        name,
        role: bunchIndex === 0 && index % 2 === 0 ? 'admin' : 'member',
      }),
    );
    let lastSuspension: PastSuspension | null = null;
    const history = [suspendHistory(current)];
    if (!suspended) {
      const releasedAt = new Date(startAt);
      releasedAt.setDate(releasedAt.getDate() + (index % 2 === 0 ? 14 : (current.days ?? 30)));
      // 영구 정지는 기간 만료로 풀리지 않음
      const releaseMethod = index % 2 === 0 || current.days === null ? 'admin' : 'expired';
      lastSuspension = { ...current, releasedAt: releasedAt.toISOString(), releaseMethod };
      history.unshift({
        at: releasedAt.toISOString(),
        type: '이용 정지 해제',
        detail: releaseMethod === 'admin' ? '관리자 해제' : '기간 만료',
      });
    }
    return {
      id: `u_${10293 + index * 7}`,
      nickname: index === WITHDRAWN_INDEX ? null : nickname,
      memberStatus: suspended ? 'suspended' : index === WITHDRAWN_INDEX ? 'withdrawn' : 'active',
      provider: PROVIDERS[index % PROVIDERS.length] ?? 'kakao',
      suspension: suspended ? current : null,
      lastSuspension,
      suspensionCount: 1,
      bunches,
      reports: createReports(index, startAt),
      duplicateCount: index % 3 === 0 ? 1 : 0,
      selfDeletedCount: index % 4 === 0 ? 1 : 0,
      history,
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

const toRow = (member: MemberDetail): MemberRow | null => {
  const suspension = member.suspension ?? member.lastSuspension;
  if (suspension === null) return null;
  return {
    id: member.id,
    nickname: member.nickname,
    bunchNames: member.bunches.map((bunch) => bunch.name),
    memberStatus: member.memberStatus,
    suspension,
    releasedAt: member.suspension ? null : (member.lastSuspension?.releasedAt ?? null),
  };
};

const rowsOf = () => members.map(toRow).filter((row) => row !== null);

/** 상태(전체·정지 중·해제됨)에 맞는 회원 수, 탭 건수에 씀 */
export const countFakeMembers = (status: SuspensionStatus) =>
  filterAndSortSuspensions(rowsOf(), status, 'latest').length;

export async function getMembers(
  params: MembersParams,
  signal?: AbortSignal,
): Promise<MembersResult> {
  await wait(signal);
  const query = params.q.trim();
  const matched = rowsOf().filter((row) => query === '' || (row.nickname ?? '').includes(query));
  return paginate(
    filterAndSortSuspensions(matched, params.status, params.sort),
    params.page,
    params.size,
  );
}

export async function getMemberDetail(id: string, signal?: AbortSignal): Promise<MemberDetail> {
  await wait(signal);
  return structuredClone(findMember(id));
}

/** 회원 이용 정지(신고 처리에서 부름, 화면설계서 5-4) */
export async function createSuspension(id: string, input: SuspendInput): Promise<void> {
  await wait();
  const member = findMember(id);
  const now = new Date();
  const days = input.period === 'permanent' ? null : input.period;
  member.memberStatus = 'suspended';
  member.suspensionCount += 1;
  member.suspension = {
    startAt: now.toISOString(),
    endAt: days === null ? null : suspensionEndDate(now, days).toISOString(),
    days,
    reason: input.reason,
  };
  member.lastSuspension = null;
  member.history.unshift(suspendHistory(member.suspension));
}

/** 회원 이용 정지 해제(화면설계서 6-3) */
export async function removeSuspension(id: string): Promise<void> {
  await wait();
  const member = findMember(id);
  if (member.suspension === null) return;
  const now = new Date().toISOString();
  member.memberStatus = 'active';
  member.lastSuspension = { ...member.suspension, releasedAt: now, releaseMethod: 'admin' };
  member.suspension = null;
  member.history.unshift({ at: now, type: '이용 정지 해제', detail: '관리자 해제' });
}
