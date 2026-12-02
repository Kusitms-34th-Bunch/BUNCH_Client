// 신고 API 응답(서버 값) → 화면 타입 변환. 요청은 api.ts, 스키마는 schemas.ts

import type { z } from 'zod';
import { ApiError, INVALID_RESPONSE_CODE } from '@app/api-core';
import { REPORT_REASON_LABEL } from '@/lib/reportLabels';
import type { HistoryItem, SuspensionPeriod } from '../types';
import type {
  accumulationSchema,
  commentSchema,
  moderationEntrySchema,
  reportDetailSchema,
  reportEntrySchema,
  reportSummarySchema,
} from './schemas';
import type {
  Accumulation,
  AutoClose,
  ReportDetail,
  ReportEntry,
  ReportResult,
  ReportRow,
  SuspensionState,
  ThreadPost,
} from './types';
import {
  periodFromServer,
  reasonFromServer,
  statusFromServer,
  targetFromServer,
  type ServerModerationAction,
  type serverSuspension,
} from '../serverValues';

export type ServerDetail = z.infer<typeof reportDetailSchema>;
export type ServerSuspension = z.infer<typeof serverSuspension>;

/** 목록 미리보기 문장(기능명세 9.3.3 로직 3): 번들 「「제목」 사진 N장」, 댓글·답글 「"내용"」, 번치 한 줄 소개(없으면 「-」) */
const previewText = (row: z.infer<typeof reportSummarySchema>) => {
  const { preview } = row;
  if (row.type === 'BUNDLE')
    return `「${preview.bundleTitle ?? ''}」 사진 ${preview.photoCount ?? 0}장`;
  if (row.type === 'BUNCH') return preview.introduction || '-';
  return `"${preview.text ?? ''}"`;
};

export const toRow = (row: z.infer<typeof reportSummarySchema>): ReportRow => ({
  id: String(row.reportNo),
  target: targetFromServer(row.type),
  preview: previewText(row),
  // 번들·번치는 작성자가 없음. 탈퇴한 작성자는 닉네임 없이(화면이 「탈퇴한 회원」)
  author:
    row.type === 'BUNDLE' || row.type === 'BUNCH'
      ? null
      : { nickname: row.authorWithdrawn ? null : (row.authorNickname ?? null) },
  bunchName: row.bunchName ?? '',
  receivedAt: row.latestReportedAt,
  latestReason: reasonFromServer(row.reason),
  reportCount: row.reportCount,
  status: statusFromServer(row.status),
});

export const toEntry = (entry: z.infer<typeof reportEntrySchema>): ReportEntry => ({
  id: String(entry.reportNo),
  reportedAt: entry.reportedAt,
  reason: reasonFromServer(entry.reason),
  detail: entry.detail ?? '',
  reporterBunch: entry.reporterBunchName ?? '',
  reporterNickname: entry.reporterWithdrawn ? null : (entry.reporterNickname ?? null),
});

const toSuspension = (
  suspension: ServerSuspension | null | undefined,
  suspensionCount: number | null | undefined,
): SuspensionState => ({
  suspended: suspension ? { endAt: suspension.endsAt ?? null } : null,
  suspensionCount: suspensionCount ?? 0,
});

const periodLabel = (period: SuspensionPeriod) => (period === 'permanent' ? '영구' : `${period}일`);

/** 처리 이력 한 줄(기능명세 9.3.4 처리 이력: 「{조치} | {처리 사유}」, 자동 처리는 「작성자 삭제 | 자동 처리」) */
const historyLabel = (
  entry: z.infer<typeof moderationEntrySchema>,
  target: ServerDetail['type'],
): Pick<HistoryItem, 'type' | 'detail'> => {
  const reason = entry.reason ? REPORT_REASON_LABEL[reasonFromServer(entry.reason)] : '-';
  const period = entry.period ? ` ${periodLabel(periodFromServer(entry.period))}` : '';
  const labels: Record<ServerModerationAction, Pick<HistoryItem, 'type' | 'detail'>> = {
    HIDE: { type: '숨김', detail: reason },
    UNHIDE: { type: '숨김 해제', detail: '관리자 해제' },
    DELETE: { type: '삭제', detail: reason },
    DISMISS: { type: '기각', detail: reason },
    // 번치 신고에서는 번치가 삭제된 경우(9.3.11 예외 「번치 삭제 | 자동 처리」)
    AUTHOR_DELETED: { type: target === 'BUNCH' ? '번치 삭제' : '작성자 삭제', detail: '자동 처리' },
    AUTHOR_WITHDRAWN: { type: '작성자 탈퇴', detail: '자동 처리' },
    SUSPEND: {
      type: `${target === 'COMMENT' || target === 'REPLY' ? '이용 정지' : '번치 이용 정지'}${period}`,
      detail: reason,
    },
    SUSPEND_BULK: { type: '정지 시 일괄 조치', detail: reason },
    SUSPEND_RELEASE: { type: '이용 정지 해제', detail: reason },
  };
  return labels[entry.action];
};

export const newestFirst = <T>(items: T[], at: (item: T) => string) =>
  [...items].sort((a, b) => new Date(at(b)).getTime() - new Date(at(a)).getTime());

/**
 * 처리 이력의 자동 처리에서 사유를 찾음
 * 번치 신고의 AUTHOR_DELETED는 번치가 삭제된 경우에만 생겨 「번치 삭제」로 봄(2026-12-03 백엔드 답변, 9.3.3 예외)
 */
export const autoCloseOf = (detail: Pick<ServerDetail, 'type' | 'actions'>): AutoClose | null => {
  if (detail.actions.some((entry) => entry.action === 'AUTHOR_WITHDRAWN'))
    return 'author_withdrawn';
  if (!detail.actions.some((entry) => entry.action === 'AUTHOR_DELETED')) return null;
  return detail.type === 'BUNCH' ? 'bunch_deleted' : 'author_deleted';
};

/**
 * 「조치」의 처리 결과. 숨김 해제 버튼은 지금 숨겨져 있는지로 판단(9.3.5 로직 3)
 * 숨김을 해제하면 결과 없음(처리 결과 필터 「숨김」에서 빠짐, 9.3.2 로직 3). 번치 신고는 숨김 처리가 없어(9.3.12) hidden을 보지 않음
 */
const resultOf = (
  detail: ServerDetail,
  hidden: boolean,
  autoClosed: AutoClose | null,
): ReportResult | null => {
  if (detail.status !== 'ACTIONED') return null;
  if (autoClosed) return 'auto';
  if (hidden) return 'hidden';
  const last = newestFirst(detail.actions, (entry) => entry.createdAt).find((entry) =>
    ['DELETE', 'SUSPEND', 'SUSPEND_BULK'].includes(entry.action),
  );
  if (last?.action === 'DELETE') return 'deleted';
  return last ? 'suspended' : null;
};

// 누적 신고 최근 조치의 글 종류(번들은 표시 없음)
const ACCUMULATION_KIND: Partial<Record<ServerDetail['type'], 'comment' | 'reply'>> = {
  COMMENT: 'comment',
  REPLY: 'reply',
};

const toAccumulation = (
  accumulation: z.infer<typeof accumulationSchema> | null | undefined,
): Accumulation | null => {
  if (!accumulation) return null;
  return {
    count: accumulation.count,
    // 서버 값이 아직 없음(백엔드 요청). 0이면 화면이 표시하지 않음
    selfDeletedCount: 0,
    recent: accumulation.recent
      // 누적 신고는 신고로 숨김·삭제된 콘텐츠만 셈(9.3.14·9.3.15). 그 밖의 조치는 최근 조치 목록에 그리지 않음
      .filter((entry) => entry.action === 'HIDE' || entry.action === 'DELETE')
      .map((entry) => ({
        at: entry.processedAt,
        label: entry.title ?? entry.text ?? '',
        kind: ACCUMULATION_KIND[entry.type],
        action: entry.action === 'HIDE' ? 'hidden' : 'deleted',
        memo: entry.memo ?? null,
      })),
    moreCount: accumulation.moreCount,
  };
};

const toThreadPost = (comment: z.infer<typeof commentSchema>): ThreadPost => ({
  authorNickname: comment.authorWithdrawn ? null : (comment.authorNickname ?? null),
  authorId: comment.authorMemberId == null ? '' : String(comment.authorMemberId),
  authorImageUrl: comment.authorWithdrawn ? undefined : (comment.authorImageUrl ?? undefined),
  bunchName: comment.bunchName ?? '',
  writtenAt: comment.createdAt,
  kind: comment.type === 'REPLY' ? 'reply' : 'comment',
  content: comment.content ?? '',
});

// 유형에 맞는 대상 정보(bundle·comment·bunch)가 없는 응답은 다른 계약 위반과 같은 오류로(INVALID_RESPONSE)
const contractError = (context: string, data: unknown) =>
  new ApiError({
    message: '응답 형식이 올바르지 않습니다.',
    category: 'validation',
    code: INVALID_RESPONSE_CODE,
    data: { context: `adminReportDetail.${context}`, response: data },
  });

/** 서버 상세 + 신고 내역 + 일괄 처리 건수 → 화면 상세 */
export const toDetail = (
  detail: ServerDetail,
  reports: ReportEntry[],
  pendingRelatedCount: number,
): ReportDetail => {
  const autoClosed = autoCloseOf(detail);
  const base = {
    id: String(detail.reportNo),
    status: statusFromServer(detail.status),
    reports,
    history: newestFirst(detail.actions, (entry) => entry.createdAt).map((entry) => ({
      at: entry.createdAt,
      ...historyLabel(entry, detail.type),
    })),
    autoClosed,
    pendingRelatedCount,
  };
  if (detail.type === 'BUNDLE') {
    const bundle = detail.bundle;
    if (!bundle) throw contractError('bundle', detail);
    return {
      ...base,
      target: 'bundle',
      result: resultOf(detail, bundle.hidden, autoClosed),
      bunch: {
        ...toSuspension(bundle.suspension, detail.suspensionCount),
        // 서버 응답에 번치 ID가 아직 없음(백엔드 요청). null이면 「외 N건 더보기」를 숨김
        id: null,
        name: bundle.bunchName ?? '',
        profileImageUrl: bundle.bunchImageUrl ?? undefined,
      },
      bundle: {
        title: bundle.title ?? '',
        photoCount: bundle.photoCount ?? 0,
        thumbnailUrls: bundle.thumbnailUrls,
        publishedAt: bundle.publishedAt,
        members: bundle.participantNicknames,
        deleted: detail.deleted,
      },
      accumulation: toAccumulation(detail.accumulation),
    };
  }
  if (detail.type === 'COMMENT' || detail.type === 'REPLY') {
    const comment = detail.comment;
    const reported = comment?.comments.find((item) => item.reported);
    if (!comment || !reported) throw contractError('comment', detail);
    // 답글 신고면 앞의 댓글이 부모
    const parent =
      reported.type === 'REPLY'
        ? comment.comments.find((item) => !item.reported && item.type === 'COMMENT')
        : undefined;
    return {
      ...base,
      target: detail.type === 'REPLY' ? 'reply' : 'comment',
      result: resultOf(detail, reported.hidden, autoClosed),
      origin: {
        bunchName: comment.bundle.bunchName ?? '',
        bundleTitle: comment.bundle.title ?? '',
        publishedAt: comment.bundle.publishedAt,
      },
      parent: parent ? toThreadPost(parent) : null,
      reported: { ...toThreadPost(reported), deleted: reported.deleted || detail.deleted },
      otherReplies: comment.otherReplyCount ?? 0,
      author: toSuspension(comment.authorSuspension, detail.suspensionCount),
      accumulation: toAccumulation(detail.accumulation),
    };
  }
  const bunch = detail.bunch;
  if (!bunch) throw contractError('bunch', detail);
  return {
    ...base,
    target: 'bunch',
    result: resultOf(detail, false, autoClosed),
    bunch: {
      ...toSuspension(bunch.suspension, detail.suspensionCount),
      name: bunch.name ?? '',
      profileImageUrl: bunch.imageUrl ?? undefined,
      // 값 목록이 명세에 없어 비공개만 따로 봄
      visibility: bunch.visibility?.toUpperCase() === 'PRIVATE' ? 'private' : 'public',
      intro: bunch.introduction ?? null,
      memberCount: bunch.memberCount ?? 0,
      bundleCount: bunch.bundleCount ?? 0,
      followerCount: bunch.followerCount ?? 0,
      createdAt: bunch.createdAt,
      adminNickname: bunch.mainAdminNickname ?? '',
      blockedByCount: bunch.blockedByCount ?? 0,
      deleted: detail.deleted,
    },
  };
};
