import type { z } from 'zod';
import { newestFirst } from '@/lib/date';
import { REPORT_REASON_LABEL, suspensionPeriodLabel } from '@/lib/reportLabels';
import type {
  BunchRole,
  HistoryItem,
  PastSuspension,
  ReceivedReportsPage,
  ReportItem,
  Suspension,
} from '../types';
import type {
  bunchDetailSchema,
  lastSuspensionSchema,
  memberDetailSchema,
  receivedReportListSchema,
  receivedReportSchema,
  suspendedBunchSchema,
  suspendedMemberSchema,
  suspensionEventSchema,
} from './schemas';
import type {
  BunchDetail,
  BunchRow,
  MemberDetail,
  MemberRow,
  MemberStatus,
  SignupProvider,
} from './types';
import {
  periodFromServer,
  reasonFromServer,
  statusCountsFromServer,
  statusFromServer,
  targetFromServer,
  type serverPeriod,
  type serverReason,
} from '../serverValues';

type ServerPeriod = z.infer<typeof serverPeriod>;
type ServerReason = z.infer<typeof serverReason>;

const toSuspension = (value: {
  startedAt: string;
  endsAt?: string | null | undefined;
  period: ServerPeriod;
  reason?: ServerReason | null | undefined;
}): Suspension => {
  const period = periodFromServer(value.period);
  return {
    startAt: value.startedAt,
    endAt: value.endsAt ?? null,
    days: period === 'permanent' ? null : period,
    reason: value.reason ? reasonFromServer(value.reason) : null,
  };
};

/** 해제 일시가 비어 오면 종료 일시(없으면 시작 일시)로 대체 */
const releasedAtOf = (
  row: {
    startedAt: string;
    endsAt?: string | null | undefined;
    releasedAt?: string | null | undefined;
  },
  suspended: boolean,
) => (suspended ? null : (row.releasedAt ?? row.endsAt ?? row.startedAt));

const MEMBER_STATUS: Record<z.infer<typeof suspendedMemberSchema>['accountStatus'], MemberStatus> =
  {
    SUSPENDED: 'suspended',
    NORMAL: 'active',
    WITHDRAWN: 'withdrawn',
  };

export const toMemberRow = (row: z.infer<typeof suspendedMemberSchema>): MemberRow => ({
  id: String(row.memberId),
  nickname: row.nickname ?? null,
  bunchName: row.bunchName ?? null,
  otherBunchCount: row.otherBunchCount,
  memberStatus: MEMBER_STATUS[row.accountStatus],
  suspension: toSuspension(row),
  releasedAt: releasedAtOf(row, row.accountStatus === 'SUSPENDED'),
});

export const toBunchRow = (row: z.infer<typeof suspendedBunchSchema>): BunchRow => ({
  id: String(row.bunchId),
  name: row.name ?? null,
  adminNickname: row.adminNickname ?? null,
  deleted: row.deleted,
  bunchStatus: row.status === 'SUSPENDED' ? 'suspended' : 'active',
  suspension: toSuspension(row),
  releasedAt: releasedAtOf(row, row.status === 'SUSPENDED'),
});

/** 처리 결과 문구(기능명세 9.2.5·9.2.9). 기각은 결과 없음 */
const actionLabel = (report: z.infer<typeof receivedReportSchema>): string | null => {
  const period = report.period ? ` ${suspensionPeriodLabel(periodFromServer(report.period))}` : '';
  switch (report.result) {
    case 'HIDDEN':
      return '숨김';
    case 'DELETED':
      return '삭제';
    case 'SUSPENDED':
      return `${report.type === 'BUNDLE' || report.type === 'BUNCH' ? '번치 이용 정지' : '이용 정지'}${period}`;
    case 'SUSPENDED_BULK':
      return '정지 시 일괄 조치';
    case 'AUTHOR_DELETED':
      return '작성자 삭제';
    case 'AUTHOR_WITHDRAWN':
      return '작성자 탈퇴';
    default:
      return null;
  }
};

const toReportItem = (report: z.infer<typeof receivedReportSchema>): ReportItem => {
  const label = actionLabel(report);
  return {
    id: String(report.reportNo),
    reportedAt: report.reportedAt,
    target: targetFromServer(report.type),
    content: report.content ?? '',
    reason: reasonFromServer(report.reason),
    reporterBunch: report.reporterBunchName ?? '',
    reporterNickname: report.reporterWithdrawn ? null : (report.reporterNickname ?? null),
    status: statusFromServer(report.status),
    action: label && report.processedAt ? { at: report.processedAt, label } : undefined,
    reportId: String(report.reportNo),
  };
};

export const toReceivedPage = (
  page: z.infer<typeof receivedReportListSchema>,
): ReceivedReportsPage => ({
  items: page.items.map(toReportItem),
  statusCounts: statusCountsFromServer(page.statusCounts),
  nextCursor: page.nextCursor ?? null,
  bunch: page.bunch
    ? {
        id: String(page.bunch.bunchId),
        name: page.bunch.name ?? null,
        // 목록·상세 매핑과 같게 서버 deleted만 봄(WITHDRAWN의 의미는 백엔드 확인 전)
        deleted: page.bunch.deleted,
        bunchStatus: page.bunch.status === 'SUSPENDED' ? 'suspended' : 'active',
        adminNickname: page.bunch.adminNickname ?? null,
        memberCount: page.bunch.memberCount,
      }
    : null,
});

const RELEASE_LABEL: Record<
  NonNullable<z.infer<typeof suspensionEventSchema>['releaseType']>,
  string
> = {
  ADMIN: '관리자 해제',
  EXPIRED: '기간 만료',
};

/** 처리 이력 한 줄(기능명세 9.2.11) */
const historyItem = (
  event: z.infer<typeof suspensionEventSchema>,
  subject: 'member' | 'bunch',
): HistoryItem => {
  const prefix = subject === 'bunch' ? '번치 ' : '';
  const reason = event.reason ? REPORT_REASON_LABEL[reasonFromServer(event.reason)] : '-';
  const period = event.period ? ` ${suspensionPeriodLabel(periodFromServer(event.period))}` : '';
  const labels: Record<z.infer<typeof suspensionEventSchema>['type'], Omit<HistoryItem, 'at'>> = {
    SUSPEND: { type: `${prefix}이용 정지${period}`, detail: reason },
    SUSPEND_RELEASE: {
      type: `${prefix}이용 정지 해제`,
      detail: event.releaseType ? RELEASE_LABEL[event.releaseType] : '-',
    },
    SUSPEND_BULK: { type: '정지 시 일괄 조치', detail: reason },
    HIDE: { type: '숨김', detail: reason },
    UNHIDE: { type: '숨김 해제', detail: '관리자 해제' },
    DELETE: { type: '삭제', detail: reason },
    DISMISS: { type: '기각', detail: reason },
    AUTHOR_DELETED: { type: '작성자 삭제', detail: '자동 처리' },
    AUTHOR_WITHDRAWN: { type: '작성자 탈퇴', detail: '자동 처리' },
  };
  return { at: event.processedAt, ...labels[event.type] };
};

const splitSuspension = (
  last: z.infer<typeof lastSuspensionSchema>,
  suspended: boolean,
): { suspension: Suspension | null; lastSuspension: PastSuspension | null } => {
  // 정지 여부는 해제 일시가 아니라 계정·번치 상태로 판단(탈퇴·정상에 해제 버튼 노출 방지)
  if (suspended) return { suspension: toSuspension(last), lastSuspension: null };
  return {
    suspension: null,
    lastSuspension: {
      ...toSuspension(last),
      releasedAt: releasedAtOf(last, false) ?? last.startedAt,
      releaseMethod: last.releaseType === 'ADMIN' ? 'admin' : 'expired',
    },
  };
};

const PROVIDERS: SignupProvider[] = ['kakao', 'google', 'apple'];
const ROLE: Record<z.infer<typeof memberDetailSchema>['bunches'][number]['role'], BunchRole> = {
  OWNER: 'owner',
  CO_OWNER: 'admin',
  MEMBER: 'member',
};

export const toMemberDetail = (detail: z.infer<typeof memberDetailSchema>): MemberDetail => {
  const provider = detail.provider?.toLowerCase();
  return {
    id: String(detail.memberId),
    nickname: detail.nickname ?? null,
    profileImageUrl: detail.profileImageUrl ?? undefined,
    memberStatus: MEMBER_STATUS[detail.accountStatus],
    provider: PROVIDERS.find((item) => item === provider) ?? null,
    ...splitSuspension(detail.lastSuspension, detail.accountStatus === 'SUSPENDED'),
    suspensionCount: detail.suspensionCount,
    bunches: detail.bunches.map((bunch) => ({ name: bunch.name, role: ROLE[bunch.role] })),
    latestReport: detail.latestReport ? toReportItem(detail.latestReport) : null,
    reportCounts: detail.reportCounts,
    history: newestFirst(detail.history, (event) => event.processedAt).map((event) =>
      historyItem(event, 'member'),
    ),
  };
};

export const toBunchDetail = (detail: z.infer<typeof bunchDetailSchema>): BunchDetail => ({
  id: String(detail.bunchId),
  name: detail.name ?? null,
  profileImageUrl: detail.imageUrl ?? undefined,
  createdAt: detail.createdAt ?? null,
  deleted: detail.deleted,
  bunchStatus: detail.status === 'SUSPENDED' ? 'suspended' : 'active',
  ...splitSuspension(detail.lastSuspension, detail.status === 'SUSPENDED'),
  suspensionCount: detail.suspensionCount,
  accumulatedCount: detail.lastSuspension.cumulativeCount ?? null,
  adminNickname: detail.adminNickname ?? null,
  memberCount: detail.memberCount,
  latestReport: detail.latestReport ? toReportItem(detail.latestReport) : null,
  reportCounts: detail.reportCounts,
  history: newestFirst(detail.history, (event) => event.processedAt).map((event) =>
    historyItem(event, 'bunch'),
  ),
});
