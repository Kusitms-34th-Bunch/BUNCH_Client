// TODO(API 연결 전 임시, #661): 번치 API가 나오면 요청 함수 본문만 실제 요청으로 교체(members.spec.md 「임시 동작」)
import { suspensionEndDate } from '@/lib/date';
import type {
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

export type BunchStatus = 'active' | 'suspended';

/** 목록 한 줄(정지 이력이 있는 번치 한 곳당 한 줄, 화면설계서 6-4) */
export type BunchRow = {
  id: string;
  name: string;
  adminNickname: string;
  bunchStatus: BunchStatus;
  /** 정지 중이면 지금 정지, 해제됐으면 마지막 정지 */
  suspension: Suspension;
  /** 해제됐으면 해제 일시(ISO), 정지 중이면 null */
  releasedAt: string | null;
};

export type BunchDetail = {
  id: string;
  name: string;
  profileImageUrl?: string | undefined;
  /** 개설 일시(ISO) */
  createdAt: string;
  bunchStatus: BunchStatus;
  suspension: Suspension | null;
  lastSuspension: PastSuspension | null;
  suspensionCount: number;
  /** 정지 사유에 함께 보이는 번들 누적 신고 횟수 */
  accumulatedCount: number;
  adminNickname: string;
  memberCount: number;
  /** 이 번치의 번들에 접수된 신고(최신순) */
  reports: ReportItem[];
  duplicateCount: number;
  selfDeletedCount: number;
  history: HistoryItem[];
};

export type BunchesParams = {
  status: SuspensionStatus;
  q: string;
  sort: SuspensionSort;
  page: number;
  size: number;
};

export type BunchesResult = { items: BunchRow[]; total: number; pageCount: number };

export type SuspendBunchInput = { period: SuspensionPeriod; reason: ReportReason; memo: string };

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
      contentDeleted: false,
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
  detail: FAKE_REASON_TEXT[suspension.reason],
});

const createSeed = (): BunchDetail[] =>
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

const toRow = (bunch: BunchDetail): BunchRow | null => {
  const suspension = bunch.suspension ?? bunch.lastSuspension;
  if (suspension === null) return null;
  return {
    id: bunch.id,
    name: bunch.name,
    adminNickname: bunch.adminNickname,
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
  const matched = rowsOf().filter((row) => query === '' || row.name.includes(query));
  return paginate(
    filterAndSortSuspensions(matched, params.status, params.sort),
    params.page,
    params.size,
  );
}

export async function getBunchDetail(id: string, signal?: AbortSignal): Promise<BunchDetail> {
  await wait(signal);
  return structuredClone(findBunch(id));
}

/** 번치 이용 정지 해제(화면설계서 6-6). 정지 중 삭제된 번들은 복구하지 않음 */
export async function removeBunchSuspension(id: string): Promise<void> {
  await wait();
  const bunch = findBunch(id);
  if (bunch.suspension === null) return;
  const now = new Date().toISOString();
  bunch.bunchStatus = 'active';
  bunch.lastSuspension = { ...bunch.suspension, releasedAt: now, releaseMethod: 'admin' };
  bunch.suspension = null;
  bunch.history.unshift({ at: now, type: '번치 이용 정지 해제', detail: '관리자 해제' });
}
