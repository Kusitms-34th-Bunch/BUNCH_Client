// 테스트 전용 신고 가짜 서버(#710에서 실제 API로 바꾸며 src/api/reports에서 옮김). 화면 테스트가 `@/api/reports/api` 대신 끼워 씀
// `api.ts`와 같은 함수 모양(화면 타입)을 돌려줌. 정지 대상 가짜 요청(`@/api/suspensions/fakeBunches`)의 번치 ID 조회를 씀

import { ApiError } from '@app/api-core';
import type * as RealApi from '@/api/reports/api';
import type { HistoryItem, ReportReason, ReportStatus, SuspensionPeriod } from '@/api/types';
import { FAKE_REASON_TEXT, paginate, wait } from '@/api/fake';
import {
  type DetailBase,
  type ReportResult,
  type ReportRow as PublicReportRow,
  type ReportsParams,
  type ReportsResult,
  type ReportEntry,
  type SuspensionState,
  type Accumulation,
  type AutoClose,
  type ThreadPost,
  type ReportDetail,
  type ProcessReportInput,
  AutoClosedError,
} from '@/api/reports/types';
import { fakeBunchIdByName } from '@/api/suspensions/fakeBunches';
import { suspensionEndDate } from '@/lib/date';

// 가짜 서버가 처리 결과를 계산하려고 행마다 들고 있는 값(실제 목록 응답에는 없음)
type ReportRow = PublicReportRow & { result: ReportResult | null };

type Seed = Omit<ReportRow, 'id' | 'receivedAt'> & { at: [number, number, number, number] };

// 처음 7개는 Figma 신고 목록(8273:145383) 예시
const SEEDS: Seed[] = [
  {
    target: 'comment',
    preview: '"진짜 못생겼다ㅋㅋ 이런 걸 왜 올리냐"',
    author: { nickname: '야르렁' },
    bunchName: '빵순이들',
    latestReason: 'harassment',
    reportCount: 3,
    status: 'received',
    result: null,
    at: [11, 1, 14, 2],
  },
  {
    target: 'bundle',
    preview: '「성수 빵지순례」 사진 12장',
    author: null,
    bunchName: '빵순이들',
    latestReason: 'spam',
    reportCount: 3,
    status: 'received',
    result: null,
    at: [11, 1, 11, 40],
  },
  {
    target: 'bunch',
    preview: '광고번치24・부업・재테크 DM 주세요',
    author: null,
    bunchName: '광고번치24',
    latestReason: 'spam',
    reportCount: 2,
    status: 'received',
    result: null,
    at: [10, 31, 22, 15],
  },
  {
    target: 'comment',
    preview: '"DM 주세요 하루 30분 부업 알려드림"',
    author: { nickname: '하람' },
    bunchName: '주말산책',
    latestReason: 'spam',
    reportCount: 5,
    status: 'received',
    result: null,
    at: [10, 31, 18, 3],
  },
  {
    target: 'comment',
    preview: '"너 진짜 별로다ㅋㅋ"',
    author: { nickname: '야르렁' },
    bunchName: '빵순이들',
    latestReason: 'harassment',
    reportCount: 1,
    status: 'received',
    result: null,
    at: [10, 31, 9, 20],
  },
  {
    target: 'bunch',
    preview: '성수러버-프로필 사진',
    author: null,
    bunchName: '프로필 사진',
    latestReason: 'inappropriate',
    reportCount: 1,
    status: 'received',
    result: null,
    at: [10, 30, 21, 47],
  },
  {
    target: 'reply',
    preview: '"너네 번치 다 알바지?"',
    author: { nickname: '경진' },
    bunchName: '퇴근런클럽',
    latestReason: 'etc',
    reportCount: 1,
    status: 'received',
    result: null,
    at: [10, 30, 13, 12],
  },
  {
    target: 'reply',
    preview: '"그 번치 사람들 다 이상함"',
    author: { nickname: '지아' },
    bunchName: '여행가조',
    latestReason: 'harassment',
    reportCount: 2,
    status: 'received',
    result: null,
    at: [10, 29, 20, 15],
  },
  {
    target: 'bundle',
    preview: '「한남동 베이커리 지도」 사진 8장',
    author: null,
    bunchName: '빵순이들',
    latestReason: 'spam',
    reportCount: 1,
    status: 'received',
    result: null,
    at: [10, 29, 21, 10],
  },
  {
    target: 'comment',
    preview: '"여기 사진 다 퍼온 거임"',
    author: { nickname: null },
    bunchName: '성수러버',
    latestReason: 'etc',
    reportCount: 1,
    // 작성자가 탈퇴해 자동 「조치」(기능명세 9.3.3 예외)
    status: 'actioned',
    result: 'auto',
    at: [10, 28, 11, 20],
  },
  {
    target: 'bundle',
    preview: '「주말 빵 투어 모집」 사진 5장',
    author: null,
    bunchName: '주말산책',
    latestReason: 'inappropriate',
    reportCount: 2,
    status: 'received',
    result: null,
    at: [10, 27, 18, 42],
  },
  {
    target: 'reply',
    preview: '"광고 그만 올려라ㅋㅋ"',
    author: { nickname: '은우' },
    bunchName: '퇴근런클럽',
    latestReason: 'harassment',
    reportCount: 1,
    status: 'received',
    result: null,
    at: [10, 26, 22, 31],
  },
  {
    target: 'comment',
    preview: '"여기 수준 왜 이래?"',
    author: { nickname: '민수' },
    bunchName: '여행가조',
    latestReason: 'harassment',
    reportCount: 2,
    status: 'reviewing',
    result: null,
    at: [10, 25, 13, 5],
  },
  {
    target: 'bundle',
    preview: '「소금빵 무료 나눔」 사진 3장',
    author: null,
    bunchName: '빵순이들',
    latestReason: 'spam',
    reportCount: 4,
    status: 'reviewing',
    result: null,
    at: [10, 24, 9, 5],
  },
  {
    target: 'bunch',
    preview: '-',
    author: null,
    bunchName: '부업모임',
    latestReason: 'spam',
    reportCount: 1,
    status: 'reviewing',
    result: null,
    at: [10, 23, 15, 40],
  },
  {
    target: 'reply',
    preview: '"DM 주세요 하루 30분 부업 알려드림"',
    author: { nickname: '소희' },
    bunchName: '주말산책',
    latestReason: 'spam',
    reportCount: 1,
    status: 'reviewing',
    result: null,
    at: [10, 22, 10, 12],
  },
  {
    target: 'comment',
    preview: '"광고 그만 몰려라ㅋㅋ"',
    author: { nickname: '경진' },
    bunchName: '퇴근런클럽',
    latestReason: 'harassment',
    reportCount: 2,
    status: 'actioned',
    result: 'hidden',
    at: [10, 28, 22, 31],
  },
  {
    target: 'bundle',
    preview: '「연남동 디저트 투어」 사진 6장',
    author: null,
    bunchName: '빵순이들',
    latestReason: 'spam',
    reportCount: 3,
    status: 'actioned',
    result: 'deleted',
    at: [10, 29, 21, 10],
  },
  {
    target: 'bunch',
    preview: '부업・재테크 정보 공유해요',
    author: null,
    bunchName: '부업천국',
    latestReason: 'spam',
    reportCount: 4,
    status: 'actioned',
    result: 'suspended',
    at: [10, 20, 16, 0],
  },
  {
    target: 'reply',
    preview: '"이런 걸 번들이라고 올리냐"',
    author: { nickname: '도윤' },
    bunchName: '주말산책',
    latestReason: 'harassment',
    reportCount: 1,
    status: 'actioned',
    result: 'auto',
    at: [10, 18, 19, 47],
  },
  {
    target: 'comment',
    preview: '"사진 예쁘네요 어디예요?"',
    author: { nickname: '예린' },
    bunchName: '여행가조',
    latestReason: 'etc',
    reportCount: 1,
    status: 'dismissed',
    result: null,
    at: [10, 19, 12, 30],
  },
  {
    target: 'bundle',
    preview: '「망원동 빵집 투어」 사진 9장',
    author: null,
    bunchName: '주말산책',
    latestReason: 'inappropriate',
    reportCount: 1,
    status: 'dismissed',
    result: null,
    at: [10, 17, 15, 0],
  },
];

const createSeed = (): ReportRow[] =>
  SEEDS.map(({ at: [month, day, hour, minute], ...seed }, index) => ({
    ...seed,
    id: String(1029 + index),
    receivedAt: new Date(2026, month - 1, day, hour, minute).toISOString(),
  }));

/* ───────────── 상세 ───────────── */

const REPORT_DETAILS = [
  '같은 광고 링크를 여러 번들에 계속 올려요.',
  '저희 번치를 근거 없이 비방해요.',
  '팔로우 걸고 DM으로 부업 권유해요.',
  '불쾌한 표현이 반복돼요.',
];
const REPORTERS: [string, string][] = [
  ['퇴근런클럽', '은우'],
  ['여행가조', '지아'],
  ['주말산책', '소희'],
  ['빵순이들', '민수'],
];

const at = (base: string, hours: number) => {
  const date = new Date(base);
  date.setHours(date.getHours() + hours);
  return date.toISOString();
};

const createEntries = (row: ReportRow): ReportEntry[] =>
  Array.from({ length: row.reportCount }, (_, index) => {
    const [reporterBunch, reporterNickname] = REPORTERS[index % REPORTERS.length] ?? ['', ''];
    return {
      id: `${row.id}-${index}`,
      reportedAt: at(row.receivedAt, -index * 20),
      reason: index === 0 ? row.latestReason : index % 2 === 0 ? 'harassment' : row.latestReason,
      detail: REPORT_DETAILS[(Number(row.id) + index) % REPORT_DETAILS.length] ?? '',
      reporterBunch,
      reporterNickname,
    };
  });

const notSuspended: SuspensionState = { suspended: null, suspensionCount: 0 };

// 누적 신고 3회(Figma 5-1 번치 누적 신고, 5-3 작성자 누적 신고)
const BUNCH_ACCUMULATION: Accumulation = {
  // 최근 3건 + 「외 2건 더보기」 = 5회
  count: 5,
  selfDeletedCount: 1,
  recent: [
    {
      at: '2026-10-29T12:10:00.000Z',
      label: '연남동 디저트 투어',
      action: 'deleted',
      memo: '같은 광고 링크를 번들 5개에 반복 게시',
    },
    {
      at: '2026-10-24T09:42:00.000Z',
      label: '크루아상 맛집 지도',
      action: 'hidden',
      memo: '선정적 이미지 1장 포함, 나머지 사진은 정상',
    },
    { at: '2026-10-18T00:05:00.000Z', label: '베이글 공동구매', action: 'deleted', memo: null },
  ],
  // 3건을 넘는 나머지(「외 N건 더보기」 확인용)
  moreCount: 2,
};
const AUTHOR_ACCUMULATION: Accumulation = {
  count: 3,
  selfDeletedCount: 1,
  recent: [
    {
      at: '2026-10-28T13:31:00.000Z',
      label: '광고 그만 몰려라ㅋㅋ',
      kind: 'comment',
      action: 'hidden',
      memo: '특정 멤버를 겨냥한 조롱, 비슷한 댓글 반복',
    },
    {
      at: '2026-10-20T04:05:00.000Z',
      label: '그 번치 다 별로임',
      kind: 'reply',
      action: 'deleted',
      memo: '다른 번치 글에도 비하성 답글 다수',
    },
    {
      at: '2026-10-12T10:47:00.000Z',
      label: 'DM 주세요 부업 알려드림',
      kind: 'comment',
      action: 'hidden',
      memo: null,
    },
  ],
  moreCount: 0,
};

const stripQuotes = (preview: string) => preview.replace(/^"|"$/g, '');
const bundleTitleOf = (preview: string) => preview.match(/「(.+)」/)?.[1] ?? preview;
const photoCountOf = (preview: string) => Number(preview.match(/사진 (\d+)장/)?.[1] ?? 0);

// 처리 이력은 조치 유형만(검토 중 전환은 이력에 남기지 않음, 기능명세 9.3.4 처리 이력)
const initialHistory = (row: ReportRow): HistoryItem[] => {
  if (row.status === 'received' || row.status === 'reviewing') return [];
  if (row.status === 'dismissed')
    return [
      { at: at(row.receivedAt, 3), type: '기각', detail: FAKE_REASON_TEXT[row.latestReason] },
    ];
  const label =
    row.result === 'hidden'
      ? '숨김'
      : row.result === 'deleted'
        ? '삭제'
        : row.result === 'suspended'
          ? '번치 이용 정지 30일'
          : null;
  if (label === null) {
    const withdrawn = row.author !== null && row.author.nickname === null;
    return [
      {
        at: at(row.receivedAt, 2),
        type: withdrawn ? '작성자 탈퇴' : '작성자 삭제',
        detail: '자동 처리',
      },
    ];
  }
  return [{ at: at(row.receivedAt, 3), type: label, detail: FAKE_REASON_TEXT[row.latestReason] }];
};

const createDetail = (row: ReportRow, index: number): ReportDetail => {
  const base: DetailBase = {
    id: row.id,
    status: row.status,
    result: row.result,
    reports: createEntries(row),
    history: initialHistory(row),
    // 작성자가 탈퇴했으면(닉네임 없음) 작성자 탈퇴, 그 밖의 자동 조치는 작성자 삭제
    autoClosed:
      row.result !== 'auto'
        ? null
        : row.author !== null && row.author.nickname === null
          ? 'author_withdrawn'
          : 'author_deleted',
    pendingRelatedCount: 0,
  };
  if (row.target === 'bundle') {
    // 빵순이들 번치는 누적 3회(Figma 5-1), 부업천국은 정지 중
    return {
      ...base,
      target: 'bundle',
      bunch: {
        id: fakeBunchIdByName(row.bunchName),
        name: row.bunchName,
        ...notSuspended,
        suspensionCount: row.bunchName === '빵순이들' ? 1 : 0,
      },
      bundle: {
        title: bundleTitleOf(row.preview),
        photoCount: photoCountOf(row.preview),
        thumbnailUrls: [],
        publishedAt: at(row.receivedAt, -48),
        members: ['야르렁', '민수'],
        deleted: row.result === 'deleted' || row.result === 'auto',
      },
      accumulation: row.bunchName === '빵순이들' ? structuredClone(BUNCH_ACCUMULATION) : null,
    };
  }
  if (row.target === 'bunch') {
    const suspended = row.result === 'suspended';
    return {
      ...base,
      target: 'bunch',
      bunch: {
        name: row.bunchName,
        visibility: 'public',
        intro: row.preview === '-' ? null : row.preview.replace(`${row.bunchName}・`, ''),
        memberCount: 3,
        bundleCount: 12,
        followerCount: 140,
        createdAt: '2026-10-18T00:00:00.000Z',
        adminNickname: '하람',
        blockedByCount: 6,
        deleted: false,
        // 정지 중으로 보이게 오늘 기준 30일
        suspended: suspended ? { endAt: suspensionEndDate(new Date(), 30).toISOString() } : null,
        suspensionCount: suspended ? 1 : 0,
      },
    };
  }
  const reported: ThreadPost & { deleted: boolean } = {
    authorNickname: row.author?.nickname ?? null,
    authorId: `u_${10418 + index}`,
    bunchName: row.bunchName,
    writtenAt: at(row.receivedAt, -1),
    kind: row.target,
    content: stripQuotes(row.preview),
    deleted: false,
  };
  return {
    ...base,
    target: row.target,
    origin: {
      bunchName: '퇴근런클럽',
      bundleTitle: '남산 순환로 10K',
      publishedAt: '2026-10-28T00:00:00.000Z',
    },
    parent:
      row.target === 'reply'
        ? {
            authorNickname: '지아',
            authorId: 'u_10301',
            bunchName: '여행가조',
            writtenAt: at(row.receivedAt, -2),
            kind: 'comment',
            content: '다음엔 우리 번치랑 같이 한강도 뛰어요!',
          }
        : null,
    reported,
    otherReplies: row.target === 'reply' ? 2 : 1,
    // 경진은 누적 3회(Figma 5-3), 정지 이력 1회. 은우(보는 사이 자동 조치되는 #R-1040)도 정지 이력 1회
    author: {
      suspended: null,
      suspensionCount: row.author?.nickname === '경진' || row.author?.nickname === '은우' ? 1 : 0,
    },
    accumulation: row.author?.nickname === '경진' ? structuredClone(AUTHOR_ACCUMULATION) : null,
  };
};

// 「은우」 답글은 상세를 보는 사이 작성자가 지운 상황(처리를 누르면 자동 조치 안내, 기능명세 9.3.3 예외)
const PENDING_AUTO_CLOSE: Record<string, AutoClose> = { '1040': 'author_deleted' };

let reports = createSeed();
let details = new Map(reports.map((row, index) => [row.id, createDetail(row, index)]));
let pendingAutoClose = { ...PENDING_AUTO_CLOSE };

/** 테스트마다 처음 데이터로 되돌림 */
export const resetFakeReports = () => {
  reports = createSeed();
  details = new Map(reports.map((row, index) => [row.id, createDetail(row, index)]));
  pendingAutoClose = { ...PENDING_AUTO_CLOSE };
};

// 검색은 작성자 닉네임 또는 번치 이름, 번들·번치 신고는 번치 이름으로만(기능명세 9.3.2 로직 1·2)
const matchesQuery = (row: ReportRow, query: string) =>
  query === '' || row.bunchName.includes(query) || (row.author?.nickname ?? '').includes(query);

export async function getReports(
  params: ReportsParams,
  signal?: AbortSignal,
): Promise<ReportsResult> {
  await wait(signal);
  const query = params.q.trim();
  const filtered = reports.filter(
    (row) =>
      (params.target === 'all' || row.target === params.target) &&
      (params.reason === 'all' || row.latestReason === params.reason) &&
      matchesQuery(row, query),
  );
  // 실제 서버처럼 탭 건수는 대상 유형·신고 사유·검색어와 관계없이 셈
  const tabCounts = { received: 0, reviewing: 0, actioned: 0, dismissed: 0 };
  for (const row of reports) tabCounts[row.status] += 1;
  const rows = filtered
    .filter((row) => row.status === params.tab)
    .filter(
      (row) => params.tab !== 'actioned' || params.result === 'all' || row.result === params.result,
    )
    .sort((a, b) =>
      params.sort === 'latest'
        ? b.receivedAt.localeCompare(a.receivedAt)
        : a.receivedAt.localeCompare(b.receivedAt),
    );
  return { ...paginate(rows, params.page, params.size), tabCounts };
}

/** 「접수」 상태 신고 건수(사이드바 Badge, 기능명세 9.3.1 상세 동작 1) */
export async function getPendingReportCount(signal?: AbortSignal): Promise<number> {
  await wait(signal);
  return reports.filter((row) => row.status === 'received').length;
}

const findRow = (id: string) => {
  const row = reports.find((item) => item.id === id);
  const detail = details.get(id);
  if (!row || !detail) throw new Error(`신고 없음: ${id}`);
  return { row, detail };
};

const setStatus = (
  row: ReportRow,
  detail: ReportDetail,
  status: ReportStatus,
  result: ReportResult | null,
) => {
  row.status = status;
  row.result = result;
  detail.status = status;
  detail.result = result;
};

// 같은 정지 대상(댓글·답글은 작성자, 번들·번치는 번치)의 신고인지
const sameSubject = (row: ReportRow, item: ReportRow) =>
  row.target === 'comment' || row.target === 'reply'
    ? // 탈퇴한 작성자(닉네임 없음)끼리는 같은 사람으로 보지 않음
      row.author?.nickname != null && item.author?.nickname === row.author.nickname
    : item.bunchName === row.bunchName && (item.target === 'bundle' || item.target === 'bunch');

// 같은 번치(번들·번치 신고) 또는 같은 작성자(댓글·답글)의 남은 접수·검토 중 신고
const relatedOpenRows = (row: ReportRow) =>
  reports.filter(
    (item) =>
      item.id !== row.id &&
      (item.status === 'received' || item.status === 'reviewing') &&
      sameSubject(row, item),
  );

const RECENT_ACCUMULATION_LIMIT = 3;

// 숨김·삭제하면 같은 번치·작성자의 누적 신고에 1회 더하고 최근 조치에 내부 메모를 남김(기능명세 9.3.5 로직 5, 9.3.15·9.3.16)
const recordAccumulation = (
  row: ReportRow,
  action: 'hidden' | 'deleted',
  memo: string,
  at: string,
) => {
  const comment = row.target === 'comment' || row.target === 'reply';
  const entry: Accumulation['recent'][number] = {
    at,
    label: comment ? stripQuotes(row.preview) : bundleTitleOf(row.preview),
    kind: row.target === 'comment' || row.target === 'reply' ? row.target : undefined,
    action,
    memo: memo.trim() === '' ? null : memo.trim(),
  };
  for (const item of reports) {
    if (item.id !== row.id && !sameSubject(row, item)) continue;
    const other = details.get(item.id);
    if (!other || other.target === 'bunch') continue;
    // 기준 미만이라 누적 정보가 없던 대상도 0회부터 셈(영역은 3회 이상일 때만 보임, 9.3.14 예외)
    other.accumulation ??= { count: 0, selfDeletedCount: 0, recent: [], moreCount: 0 };
    const { accumulation } = other;
    accumulation.count += 1;
    accumulation.recent.unshift({ ...entry });
    if (accumulation.recent.length > RECENT_ACCUMULATION_LIMIT) {
      accumulation.recent.pop();
      accumulation.moreCount += 1;
    }
  }
};

/**
 * 상세를 처음 열면 그 대상의 「접수」 신고를 「검토 중」으로 바꿈(기능명세 9.3.1 로직 3). 다시 열어도 바뀌지 않음
 * 실제로는 서버가 상세 조회 때 처리한다고 가정
 */
export async function getReportDetail(id: string, signal?: AbortSignal): Promise<ReportDetail> {
  await wait(signal);
  const { row, detail } = findRow(id);
  if (row.status === 'received') {
    setStatus(row, detail, 'reviewing', null);
  }
  detail.pendingRelatedCount = relatedOpenRows(row).length;
  return structuredClone(detail);
}

// 처리 사유는 그 콘텐츠의 신고 사유 중 가장 많은 것, 같으면 가장 최근(기능명세 9.3.14 로직 5)
const processReason = (entries: ReportEntry[]): ReportReason => {
  const counts = new Map<ReportReason, number>();
  for (const entry of entries) counts.set(entry.reason, (counts.get(entry.reason) ?? 0) + 1);
  let best = entries[0]?.reason ?? 'etc';
  for (const entry of entries) {
    if ((counts.get(entry.reason) ?? 0) > (counts.get(best) ?? 0)) best = entry.reason;
  }
  return best;
};

const periodText = (period: SuspensionPeriod) => (period === 'permanent' ? '영구' : `${period}일`);

export async function processReport(id: string, input: ProcessReportInput): Promise<void> {
  await wait();
  const { row, detail } = findRow(id);
  // 이미 처리된 신고는 다시 처리하지 않음(일괄 조치된 신고를 낡은 화면에서 누른 경우)
  if (row.status !== 'received' && row.status !== 'reviewing') {
    // 실제 서버처럼 409 ADMIN_002
    throw new ApiError({
      message: '이미 처리됨',
      category: 'server',
      status: 409,
      code: 'ADMIN_002',
    });
  }
  const autoClose = pendingAutoClose[id];
  if (autoClose) {
    delete pendingAutoClose[id];
    setStatus(row, detail, 'actioned', 'auto');
    detail.autoClosed = autoClose;
    if (detail.target === 'bundle') detail.bundle.deleted = true;
    if (detail.target === 'comment' || detail.target === 'reply') detail.reported.deleted = true;
    detail.history.unshift({
      at: new Date().toISOString(),
      type:
        autoClose === 'author_withdrawn'
          ? '작성자 탈퇴'
          : autoClose === 'bunch_deleted'
            ? '번치 삭제'
            : '작성자 삭제',
      detail: '자동 처리',
    });
    throw new AutoClosedError(autoClose);
  }
  const now = new Date().toISOString();
  const reason = FAKE_REASON_TEXT[processReason(detail.reports)];
  if (input.action === 'dismiss') {
    setStatus(row, detail, 'dismissed', null);
    detail.history.unshift({ at: now, type: '기각', detail: reason });
    return;
  }
  if (input.action === 'hide' || input.action === 'delete') {
    setStatus(row, detail, 'actioned', input.action === 'hide' ? 'hidden' : 'deleted');
    detail.history.unshift({
      at: now,
      type: input.action === 'hide' ? '숨김' : '삭제',
      detail: reason,
    });
    if (input.action === 'delete') {
      if (detail.target === 'bundle') detail.bundle.deleted = true;
      if (detail.target === 'comment' || detail.target === 'reply') detail.reported.deleted = true;
    }
    if (detail.target !== 'bunch') {
      recordAccumulation(row, input.action === 'hide' ? 'hidden' : 'deleted', input.memo, now);
    }
    return;
  }
  if (input.action !== 'suspend') return;
  // 이용 정지: 번들 신고는 번치 정지·번들 삭제, 댓글·답글은 작성자 정지·숨김, 번치 신고는 번치 정지(9.3.18·9.3.19·9.3.12)
  const endAt =
    input.period === 'permanent' ? null : suspensionEndDate(new Date(), input.period).toISOString();
  setStatus(row, detail, 'actioned', 'suspended');
  const type =
    detail.target === 'comment' || detail.target === 'reply' ? '이용 정지' : '번치 이용 정지';
  detail.history.unshift({ at: now, type: `${type} ${periodText(input.period)}`, detail: reason });
  if (detail.target === 'bundle') {
    detail.bundle.deleted = true;
    detail.bunch.suspended = { endAt };
    detail.bunch.suspensionCount += 1;
  } else if (detail.target === 'bunch') {
    detail.bunch.suspended = { endAt };
    detail.bunch.suspensionCount += 1;
  } else {
    detail.author.suspended = { endAt };
    detail.author.suspensionCount += 1;
  }
  for (const other of relatedOpenRows(row)) {
    const otherDetail = details.get(other.id);
    if (!otherDetail) continue;
    setStatus(other, otherDetail, 'actioned', 'suspended');
    otherDetail.history.unshift({ at: now, type: '정지 시 일괄 조치', detail: reason });
    // 같은 번치·작성자라 그 상세에도 정지 중으로 보임
    if (otherDetail.target === 'bundle' || otherDetail.target === 'bunch') {
      otherDetail.bunch.suspended = { endAt };
      if (detail.target === 'bundle' || detail.target === 'bunch') {
        otherDetail.bunch.suspensionCount = detail.bunch.suspensionCount;
      }
    } else if (detail.target === 'comment' || detail.target === 'reply') {
      otherDetail.author.suspended = { endAt };
      otherDetail.author.suspensionCount = detail.author.suspensionCount;
    }
  }
}

/** 숨김 해제(기능명세 9.3.5 로직 3): 콘텐츠를 다시 보이게 하고 처리 이력에 남김. 상태는 「조치」 그대로 */
export async function unhideReport(id: string): Promise<void> {
  await wait();
  const { row, detail } = findRow(id);
  if (row.result !== 'hidden') return;
  row.result = null;
  detail.result = null;
  detail.history.unshift({
    at: new Date().toISOString(),
    type: '숨김 해제',
    detail: '관리자 해제',
  });
}

// 실제 api.ts와 같은 함수 모양인지 컴파일 때 확인(vi.mock 팩토리는 타입 검사를 받지 않아, api.ts가 바뀌면 여기서 먼저 깨지게)
const apiShape = {
  getReports,
  getPendingReportCount,
  getReportDetail,
  processReport,
  unhideReport,
} satisfies typeof RealApi;
void apiShape;
