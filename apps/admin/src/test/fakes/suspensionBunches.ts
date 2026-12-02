// 테스트 전용 번치 가짜 서버(#714에서 옮김). 번치 ID 조회(`fakeBunchIdByName`)는 신고 가짜 서버도 씀

import { ApiError } from '@app/api-core';
import type { BunchRow, BunchDetail, BunchesParams, BunchesResult } from '@/api/suspensions/types';
import type {
  ReceivedReportsFilter,
  ReceivedReportsPage,
  HistoryItem,
  PastSuspension,
  ReportItem,
  ReportReason,
  ReportStatus,
  Suspension,
  SuspensionStatus,
} from '@/api/types';
import { paginate, wait } from '@/api/fake';
import { suspensionEndDate } from '@/lib/date';
import { countReports, pageReports } from './receivedReports';
import { FAKE_REASON_TEXT, filterAndSortSuspensions } from './suspensionList';

// 가짜 서버가 들고 있는 번치(받은 번들 신고 전체를 가지고 상세·신고 내역을 만듦)
type FakeBunch = Omit<BunchDetail, 'latestReport' | 'reportCounts'> & {
  reports: ReportItem[];
  duplicateCount: number;
  selfDeletedCount: number;
};

const SEEDS: { name: string; admin: string; days: number | null; reason: ReportReason }[] = [
  { name: '빵순이들', admin: '야르렁', days: 30, reason: 'spam' },
  { name: '광고번치24', admin: '광고왕', days: null, reason: 'spam' },
  { name: '성수러버', admin: '수아', days: 7, reason: 'inappropriate' },
  { name: '주말산책', admin: '도윤', days: 30, reason: 'harassment' },
  { name: '여행가조', admin: '은지', days: 7, reason: 'etc' },
];
// 앞 3곳은 정지 중, 나머지는 해제됨
const SUSPENDED_COUNT = 3;
const BUNDLE_TITLES = [
  '성수 빵지순례',
  '한남동 베이커리 지도',
  '주말 빵 투어 모집',
  '소금빵 무료 나눔',
];
const REPORTER_BUNCHES = ['퇴근런클럽', '여행가조', '주말산책', '빵순이들'];
const REPORTERS = ['은우', '지아', '소희', '민수'];

// 신고 조회 및 처리의 번들 신고 ID(가짜 데이터끼리 연결)
const BUNDLE_REPORT_IDS = ['1030', '1037', '1039', '1042'];

/** 번치 이름으로 회원・번치 관리의 번치 ID 찾기(신고 상세 → 번치 번들 신고 내역 연결용, 가짜 데이터 전용) */
export const fakeBunchIdByName = (name: string) =>
  bunches.find((bunch) => bunch.name === name)?.id ?? null;

const createReports = (index: number, startAt: Date): ReportItem[] =>
  BUNDLE_TITLES.slice(0, (index % 2) + 3).map((title, reportIndex): ReportItem => {
    const reportedAt = new Date(startAt);
    reportedAt.setHours(reportedAt.getHours() - reportIndex * 40 - 1);
    const status: ReportStatus = reportIndex === 3 ? 'dismissed' : 'actioned';
    return {
      id: `br-${index}-${reportIndex}`,
      reportId: BUNDLE_REPORT_IDS[reportIndex % BUNDLE_REPORT_IDS.length] ?? '1030',
      reportedAt: reportedAt.toISOString(),
      target: 'bundle',
      content: reportIndex === 0 ? `「${title}」 사진 12장` : `「${title}」`,
      reason: reportIndex === 2 ? 'inappropriate' : 'spam',
      reporterBunch: REPORTER_BUNCHES[reportIndex % REPORTER_BUNCHES.length] ?? '퇴근런클럽',
      reporterNickname: REPORTERS[reportIndex % REPORTERS.length] ?? '은우',
      status,
      action:
        status === 'actioned'
          ? { at: startAt.toISOString(), label: reportIndex === 2 ? '정지 시 일괄 조치' : '삭제' }
          : undefined,
    };
  });

const suspendHistory = (suspension: Suspension): HistoryItem => ({
  at: suspension.startAt,
  type: suspension.days === null ? '번치 영구 정지' : `번치 이용 정지 ${suspension.days}일`,
  detail: suspension.reason ? FAKE_REASON_TEXT[suspension.reason] : '-',
});

const createSeed = (): FakeBunch[] =>
  SEEDS.map((seed, index) => {
    const startAt = new Date(2026, 10, 1, 15, 30);
    startAt.setHours(startAt.getHours() - index * 45);
    const current: Suspension = {
      startAt: startAt.toISOString(),
      endAt: seed.days === null ? null : suspensionEndDate(startAt, seed.days).toISOString(),
      days: seed.days,
      reason: seed.reason,
    };
    const suspended = index < SUSPENDED_COUNT;
    const history = [suspendHistory(current)];
    let lastSuspension: PastSuspension | null = null;
    if (!suspended) {
      const releasedAt = new Date(startAt);
      releasedAt.setDate(releasedAt.getDate() + (current.days ?? 30));
      lastSuspension = {
        ...current,
        releasedAt: releasedAt.toISOString(),
        releaseMethod: 'expired',
      };
      history.unshift({
        at: lastSuspension.releasedAt,
        type: '번치 이용 정지 해제',
        detail: '기간 만료',
      });
    }
    return {
      id: `b_${2041 + index * 13}`,
      name: seed.name,
      createdAt: new Date(2026, 2, 12 + index).toISOString(),
      bunchStatus: suspended ? 'suspended' : 'active',
      suspension: suspended ? current : null,
      lastSuspension,
      suspensionCount: 1,
      accumulatedCount: 3,
      adminNickname: seed.admin,
      deleted: false,
      memberCount: 8 - index,
      reports: createReports(index, startAt),
      duplicateCount: index % 2 === 0 ? 1 : 0,
      selfDeletedCount: index === 0 ? 1 : 0,
      history,
    };
  });

let bunches = createSeed();

/** 테스트마다 처음 데이터로 되돌림 */
export const resetFakeBunches = () => {
  bunches = createSeed();
};

const findBunch = (id: string) => {
  const bunch = bunches.find((item) => item.id === id);
  if (!bunch) throw new Error(`번치 없음: ${id}`);
  return bunch;
};

const toRow = (bunch: FakeBunch): BunchRow | null => {
  const suspension = bunch.suspension ?? bunch.lastSuspension;
  if (suspension === null) return null;
  return {
    id: bunch.id,
    name: bunch.name,
    adminNickname: bunch.adminNickname,
    deleted: bunch.deleted,
    bunchStatus: bunch.bunchStatus,
    suspension,
    releasedAt: bunch.suspension ? null : (bunch.lastSuspension?.releasedAt ?? null),
  };
};

const rowsOf = () => bunches.map(toRow).filter((row) => row !== null);

/** 상태(전체·정지 중·해제됨)에 맞는 번치 수, 탭 건수에 씀 */
export const countFakeBunches = (status: SuspensionStatus) =>
  filterAndSortSuspensions(rowsOf(), status, 'latest').length;

export async function getBunches(
  params: BunchesParams,
  signal?: AbortSignal,
): Promise<BunchesResult> {
  await wait(signal);
  const query = params.q.trim();
  const matched = rowsOf().filter((row) => query === '' || (row.name ?? '').includes(query));
  return paginate(
    filterAndSortSuspensions(matched, params.status, params.sort),
    params.page,
    params.size,
  );
}

export async function getBunchDetail(id: string, signal?: AbortSignal): Promise<BunchDetail> {
  await wait(signal);
  const { reports, duplicateCount, selfDeletedCount, ...bunch } = structuredClone(findBunch(id));
  return {
    ...bunch,
    latestReport: reports[0] ?? null,
    reportCounts: countReports(reports, duplicateCount, selfDeletedCount),
  };
}

export async function getBunchReports(
  id: string,
  filter: ReceivedReportsFilter,
  cursor: string | null,
  signal?: AbortSignal,
): Promise<ReceivedReportsPage> {
  await wait(signal);
  return pageReports(structuredClone(findBunch(id).reports), filter, cursor);
}

/** 번치 이용 정지 해제(화면설계서 6-6). 정지 중 삭제된 번들은 복구하지 않음 */
export async function removeBunchSuspension(id: string): Promise<void> {
  await wait();
  const bunch = findBunch(id);
  if (bunch.suspension === null) {
    // 실제 서버처럼 이미 해제된 대상은 409 ADMIN_002
    throw new ApiError({
      message: '이미 해제됨',
      category: 'server',
      status: 409,
      code: 'ADMIN_002',
    });
  }
  const now = new Date().toISOString();
  bunch.bunchStatus = 'active';
  bunch.lastSuspension = { ...bunch.suspension, releasedAt: now, releaseMethod: 'admin' };
  bunch.suspension = null;
  bunch.history.unshift({ at: now, type: '번치 이용 정지 해제', detail: '관리자 해제' });
}
