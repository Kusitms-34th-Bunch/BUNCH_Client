import type { z } from 'zod';
import { ApiError, INVALID_RESPONSE_CODE } from '@app/api-core';
import { newestFirst } from '@/lib/date';
import { REPORT_REASON_LABEL, suspensionPeriodLabel } from '@/lib/reportLabels';
import type { HistoryItem } from '../types';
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
type ServerSuspension = z.infer<typeof serverSuspension>;

/** 목록 미리보기 문장(기능명세 9.3.3 로직 3) */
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
  author:
    row.type === 'BUNDLE' || row.type === 'BUNCH'
      ? null
      : {
          nickname: row.authorWithdrawn ? null : (row.authorNickname ?? null),
          id: row.authorMemberId == null ? '' : String(row.authorMemberId),
        },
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

/** 처리 이력 한 줄(기능명세 9.3.4 처리 이력) */
const historyLabel = (
  entry: z.infer<typeof moderationEntrySchema>,
  target: ServerDetail['type'],
): Pick<HistoryItem, 'type' | 'detail'> => {
  const reason = entry.reason ? REPORT_REASON_LABEL[reasonFromServer(entry.reason)] : '-';
  const period = entry.period ? ` ${suspensionPeriodLabel(periodFromServer(entry.period))}` : '';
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

/** 번치 신고의 AUTHOR_DELETED는 번치 삭제 때만 생겨 「번치 삭제」로 판단(백엔드 계약, 9.3.3 예외) */
export const autoCloseOf = (detail: Pick<ServerDetail, 'type' | 'actions'>): AutoClose | null => {
  if (detail.actions.some((entry) => entry.action === 'AUTHOR_WITHDRAWN'))
    return 'author_withdrawn';
  if (!detail.actions.some((entry) => entry.action === 'AUTHOR_DELETED')) return null;
  return detail.type === 'BUNCH' ? 'bunch_deleted' : 'author_deleted';
};

/**
 * 숨김 여부는 이력이 아니라 지금 상태로 판단(9.3.5 로직 3). 숨김 해제하면 결과 없음(9.3.2 로직 3)
 * 번치 신고는 숨김 처리가 없음(9.3.12)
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
    // 0이면 화면이 표시하지 않음(9.3.14 로직 6)
    selfDeletedCount: accumulation.selfDeletedCount,
    recent: accumulation.recent
      // 누적 신고는 숨김·삭제된 콘텐츠만 집계(9.3.14·9.3.15)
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

// 유형에 맞는 대상 정보가 없는 응답도 계약 위반(INVALID_RESPONSE)으로 처리
const contractError = (context: string, data: unknown) =>
  new ApiError({
    message: '응답 형식이 올바르지 않습니다.',
    category: 'validation',
    code: INVALID_RESPONSE_CODE,
    data: { context: `adminReportDetail.${context}`, response: data },
  });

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
        // 없으면 「외 N건 더보기」를 숨김
        id: bundle.bunchId == null ? null : String(bundle.bunchId),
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
