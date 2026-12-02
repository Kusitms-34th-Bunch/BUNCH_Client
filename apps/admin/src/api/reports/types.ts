// 신고 화면 타입과 업무 오류. 서버 응답 모양은 schemas.ts의 zod 스키마가 정하고(생성 타입과 satisfies), mappers.ts가 이 타입으로 바꿈
import { isApiError } from '@app/api-core';
import type {
  ReportStatus,
  ReportReason,
  ReportTarget,
  SuspensionPeriod,
  HistoryItem,
} from '../types';

/** 「조치」 탭의 처리 결과(기능명세 9.3.2 상세 동작 9). 자동 처리는 작성자 삭제·탈퇴·번치 삭제 */
export const REPORT_RESULTS = ['hidden', 'deleted', 'suspended', 'auto'] as const;
export type ReportResult = (typeof REPORT_RESULTS)[number];

/** 목록 한 줄(같은 대상의 신고를 한 줄로 묶음, 기능명세 9.3.3 로직 1) */
export type ReportRow = {
  /** 신고 대상 묶음 ID(「#R-1029」의 1029) */
  id: string;
  target: ReportTarget;
  /** 신고 접수 때 저장한 미리보기(번들 「「제목」 사진 N장」, 댓글·답글 「"내용"」, 번치 한 줄 소개) */
  preview: string;
  /** 작성자 닉네임. 번들·번치처럼 작성자가 없으면 null, 탈퇴했으면 「탈퇴한 회원」을 화면이 그림 */
  author: { nickname: string | null } | null;
  bunchName: string;
  /** 가장 최근 신고 일시(ISO)·사유 */
  receivedAt: string;
  latestReason: ReportReason;
  /** 지금까지 쌓인 전체 신고 건수(중복 포함) */
  reportCount: number;
  status: ReportStatus;
};

export type ReportsParams = {
  tab: ReportStatus;
  target: ReportTarget | 'all';
  reason: ReportReason | 'all';
  /** 「조치」 탭에서만 씀 */
  result: ReportResult | 'all';
  q: string;
  sort: 'latest' | 'oldest';
  page: number;
  size: number;
};

export type ReportsResult = {
  items: ReportRow[];
  total: number;
  pageCount: number;
  /** 탭별 대상 수. 서버가 대상 유형·신고 사유·검색어와 관계없이 센 값(필터를 바꿔도 그대로, 9.3.1) */
  tabCounts: Record<ReportStatus, number>;
};

/** 신고 한 건(신고 내역 카드, 기능명세 9.3.6·9.3.10·9.3.13) */
export type ReportEntry = {
  id: string;
  reportedAt: string;
  reason: ReportReason;
  /** 신고자가 적은 상세 내용 */
  detail: string;
  /** 신고가 접수된(신고자가 속한) 번치 */
  reporterBunch: string;
  /** 탈퇴한 신고자면 null(「신고자: 탈퇴한 회원」) */
  reporterNickname: string | null;
};

/** 번치·회원의 이용 정지 상태(정지 이력 표시 9.3.17, 정지 중 표시 9.3.5 예외) */
export type SuspensionState = {
  /** 지금 정지 중이면 종료 일시(영구는 null) */
  suspended: { endAt: string | null } | null;
  /** 지금까지 이용 정지된 횟수 */
  suspensionCount: number;
};

/** 누적 신고(기능명세 9.3.14~9.3.16) */
export type Accumulation = {
  /** 신고로 숨김·삭제된 콘텐츠 수 */
  count: number;
  /** 신고 후 자진 삭제 횟수(참고용) */
  selfDeletedCount: number;
  /** 최근 조치 이력 최대 3건(최신순) */
  recent: {
    at: string;
    /** 번들 제목 또는 댓글·답글 내용 */
    label: string;
    kind?: 'comment' | 'reply' | undefined;
    action: 'hidden' | 'deleted';
    memo: string | null;
  }[];
  /** 3건을 넘는 나머지 수 */
  moreCount: number;
};

/** 자동 조치 사유(기능명세 9.3.3 예외) */
export type AutoClose = 'author_deleted' | 'author_withdrawn' | 'bunch_deleted';

export type DetailBase = {
  id: string;
  status: ReportStatus;
  result: ReportResult | null;
  /** 최신순 신고 */
  reports: ReportEntry[];
  /** 최신순 처리 이력 */
  history: HistoryItem[];
  /** 자동 조치됐으면 사유(처리 영역·버튼 숨김) */
  autoClosed: AutoClose | null;
  /** 이용 정지하면 함께 「조치」될 남은 접수·검토 중 신고 수(정지 확인창 문구) */
  pendingRelatedCount: number;
};

export type BundleReportDetail = DetailBase & {
  target: 'bundle';
  bunch: SuspensionState & {
    /** 회원・번치 관리의 번치 ID(누적 신고 「외 N건 더보기」 연결). 정지 이력이 없어 거기 없으면 null */
    id: string | null;
    name: string;
    profileImageUrl?: string | undefined;
  };
  bundle: {
    title: string;
    photoCount: number;
    /** 앞 사진 썸네일 주소(최대 4장). 삭제된 번들은 사진을 보관하지 않아 빈 배열 */
    thumbnailUrls: string[];
    publishedAt: string;
    members: string[];
    /** 작성자 또는 관리자가 삭제함(사진은 보관하지 않음) */
    deleted: boolean;
  };
  accumulation: Accumulation | null;
};

/** 스레드의 댓글·답글 한 개 */
export type ThreadPost = {
  /** 탈퇴했으면 null */
  authorNickname: string | null;
  authorId: string;
  /** 작성자 프로필 이미지(탈퇴했거나 없으면 undefined, 화면은 기본 이미지) */
  authorImageUrl?: string | undefined;
  bunchName: string;
  writtenAt: string;
  kind: 'comment' | 'reply';
  content: string;
};

export type CommentReportDetail = DetailBase & {
  target: 'comment' | 'reply';
  /** 원본 번들 한 줄 */
  origin: { bunchName: string; bundleTitle: string; publishedAt: string };
  /** 답글 신고면 부모 댓글 */
  parent: ThreadPost | null;
  /** 신고된 댓글·답글 */
  reported: ThreadPost & { deleted: boolean };
  /** 신고되지 않은 답글 수 */
  otherReplies: number;
  author: SuspensionState;
  accumulation: Accumulation | null;
};

export type BunchReportDetail = DetailBase & {
  target: 'bunch';
  bunch: SuspensionState & {
    name: string;
    profileImageUrl?: string | undefined;
    visibility: 'public' | 'private';
    /** 신고 접수 때 저장한 한 줄 소개(없으면 null) */
    intro: string | null;
    memberCount: number;
    bundleCount: number;
    followerCount: number;
    createdAt: string;
    adminNickname: string;
    blockedByCount: number;
    deleted: boolean;
  };
};

export type ReportDetail = BundleReportDetail | CommentReportDetail | BunchReportDetail;

/** 처리 방법(기능명세 9.3.5·9.3.9·9.3.12) */
export type ReportAction = 'hide' | 'delete' | 'dismiss' | 'suspend';
/** 이용 정지일 때만 기간을 보냄 */
export type ProcessReportInput =
  | { action: 'suspend'; period: SuspensionPeriod; memo: string }
  | { action: Exclude<ReportAction, 'suspend'>; memo: string };

/**
 * 보는 사이 작성자가 지우거나 탈퇴해 자동 조치된 경우(처리하지 않음, 기능명세 9.3.3 예외)
 * 서버는 409 `ADMIN_002` 하나만 주므로, api.ts가 상세를 다시 받아 처리 이력의 자동 처리로 사유를 찾아 이 오류로 바꿈
 */
/** 이미 처리됐거나 대상이 삭제된 신고, 이미 정지 중인 대상(409 ADMIN_002, 2026-12-03 백엔드 답변) */
export const isAlreadyHandled = (error: unknown) =>
  isApiError(error) && error.status === 409 && error.code === 'ADMIN_002';

export class AutoClosedError extends Error {
  readonly reason: AutoClose;
  constructor(reason: AutoClose) {
    super(`자동 조치됨: ${reason}`);
    this.name = 'AutoClosedError';
    this.reason = reason;
  }
}
