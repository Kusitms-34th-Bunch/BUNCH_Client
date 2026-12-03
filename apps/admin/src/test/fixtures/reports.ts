// 신고 API 서버 모양 응답 픽스처(schemas.ts 기준). 화면 테스트가 fetch 흉내 응답으로 씀
// 기본값에 덮어쓰기만 함. 덮어쓰는 키·반환 모양은 스키마 입력 타입으로 검사

import type { z } from 'zod';
import type {
  accumulationSchema,
  commentSchema,
  reportDetailSchema,
  reportEntrySchema,
  reportListSchema,
  reportSummarySchema,
} from '@/api/reports/schemas';

type Overrides = Record<string, unknown>;
type Summary = z.input<typeof reportSummarySchema>;
type Entry = z.input<typeof reportEntrySchema>;
type Detail = z.input<typeof reportDetailSchema>;

/** 목록 한 행(`ReportSummary`) */
export const reportSummary = (reportNo: number, overrides: Partial<Summary> = {}): Summary => ({
  reportNo,
  type: 'COMMENT',
  preview: { text: '댓글' },
  authorMemberId: 7,
  authorNickname: '야르렁',
  authorWithdrawn: false,
  bunchName: '빵순이들',
  reason: 'HARASSMENT',
  reportCount: 1,
  status: 'RECEIVED',
  latestReportedAt: '2026-11-01T05:00:00Z',
  deleted: false,
  ...overrides,
});

/** 목록 응답(`AdminReportListResponse`). 전체 건수는 따로 안 주면 행 수 */
export const reportList = (
  items: Summary[],
  {
    totalCount = items.length,
    statusCounts = {},
    page = 1,
    size = 8,
  }: Partial<Omit<z.input<typeof reportListSchema>, 'items'>> = {},
): z.input<typeof reportListSchema> => ({ items, totalCount, statusCounts, page, size });

/** 신고 한 건(`ReportEntry`) */
export const reportEntry = (reportNo: number, overrides: Partial<Entry> = {}): Entry => ({
  reportNo,
  reason: 'SPAM',
  detail: '같은 광고 링크를 여러 번들에 계속 올려요.',
  reporterBunchName: '퇴근런클럽',
  reporterNickname: '은우',
  reporterWithdrawn: false,
  reportedAt: '2026-11-01T02:40:00Z',
  status: 'REVIEWING',
  ...overrides,
});

// 상세 공통 필드. 리터럴이 string으로 넓어지지 않게 상세 타입에서 가져옴
const detailBase = (reportNo: number) => ({
  reportNo,
  status: 'REVIEWING' as Detail['status'],
  reportCount: 1,
  receivedCount: 0,
  unhandledCount: 1,
  deleted: false,
  latestReport: reportEntry(reportNo),
  actions: [] as Detail['actions'],
  suspensionCount: 0,
  accumulation: null,
});

/** 번들 신고 상세(`AdminReportDetailResponse` + `bundle`) */
export const bundleReportDetail = (
  reportNo: number,
  overrides: Partial<Detail> = {},
  bundle: Overrides = {},
): Detail => ({
  ...detailBase(reportNo),
  type: 'BUNDLE',
  bundle: {
    bunchId: 24,
    title: '성수 빵지순례',
    bunchName: '빵순이들',
    bunchImageUrl: null,
    publishedAt: '2026-10-30T02:40:00Z',
    participantNicknames: ['야르렁', '민수'],
    photoCount: 12,
    thumbnailUrls: [],
    hidden: false,
    suspension: null,
    ...bundle,
  },
  ...overrides,
});

/** 댓글·답글 스레드의 글 한 개(`AdminComment`) */
export const reportComment = (
  overrides: Partial<z.input<typeof commentSchema>> = {},
): z.input<typeof commentSchema> => ({
  type: 'COMMENT',
  authorMemberId: 10301,
  authorNickname: '지아',
  authorWithdrawn: false,
  authorImageUrl: null,
  bunchName: '여행가조',
  createdAt: '2026-10-31T00:20:00Z',
  content: '다음엔 우리 번치랑 같이 한강도 뛰어요!',
  reported: false,
  deleted: false,
  hidden: false,
  ...overrides,
});

/** 댓글·답글 신고 상세. `reported`는 신고된 글, 답글이면 부모 댓글을 앞에 둠 */
export const commentReportDetail = (
  reportNo: number,
  overrides: Partial<Detail> = {},
  reported: Overrides = {},
): Detail => {
  const reportedComment = reportComment({
    authorMemberId: 10418,
    authorNickname: '야르렁',
    bunchName: '빵순이들',
    content: '너 진짜 별로다ㅋㅋ',
    reported: true,
    ...reported,
  });
  const isReply = reportedComment.type === 'REPLY';
  return {
    ...detailBase(reportNo),
    type: isReply ? 'REPLY' : 'COMMENT',
    comment: {
      bundle: {
        title: '남산 순환로 10K',
        bunchName: '퇴근런클럽',
        publishedAt: '2026-10-28T00:00:00Z',
      },
      comments: isReply ? [reportComment(), reportedComment] : [reportedComment],
      otherReplyCount: isReply ? 2 : 1,
      authorSuspension: null,
    },
    ...overrides,
  };
};

/** 번치 신고 상세(`AdminReportDetailResponse` + `bunch`) */
export const bunchReportDetail = (
  reportNo: number,
  overrides: Partial<Detail> = {},
  bunch: Overrides = {},
): Detail => ({
  ...detailBase(reportNo),
  type: 'BUNCH',
  bunch: {
    name: '광고번치24',
    imageUrl: null,
    visibility: 'PUBLIC',
    introduction: '부업・재테크 DM 주세요',
    createdAt: '2026-10-18T00:00:00Z',
    memberCount: 3,
    bundleCount: 12,
    followerCount: 140,
    blockedByCount: 6,
    mainAdminNickname: '하람',
    suspension: null,
    ...bunch,
  },
  ...overrides,
});

/** 누적 신고(`AdminAccumulation`) */
export const reportAccumulation = (
  overrides: Partial<z.input<typeof accumulationSchema>> = {},
): z.input<typeof accumulationSchema> => ({
  count: 5,
  threshold: 3,
  recent: [
    {
      processedAt: '2026-10-29T12:10:00Z',
      type: 'BUNDLE',
      title: '연남동 디저트 투어',
      action: 'DELETE',
      memo: '같은 광고 링크를 번들 5개에 반복 게시',
    },
    {
      processedAt: '2026-10-24T09:42:00Z',
      type: 'BUNDLE',
      title: '크루아상 맛집 지도',
      action: 'HIDE',
      memo: null,
    },
    {
      processedAt: '2026-10-18T00:05:00Z',
      type: 'BUNDLE',
      title: '베이글 공동구매',
      action: 'DELETE',
      memo: null,
    },
  ],
  moreCount: 2,
  selfDeletedCount: 0,
  ...overrides,
});
