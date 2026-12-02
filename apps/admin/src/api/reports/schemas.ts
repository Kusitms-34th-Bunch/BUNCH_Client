// 신고 API 응답 스키마. 서버 모양 그대로 zod로 검사하고 생성 타입과 satisfies로 묶음(data-layer.md). 화면 값 변환은 mappers.ts

import type { components } from '@app/api-core/generated';
import { type ApiContract } from '@app/api-core';
import { z } from 'zod';
import {
  serverModerationAction,
  serverReason,
  serverStatus,
  serverSuspension,
  serverTarget,
} from '../serverValues';

type Schemas = components['schemas'];

export const reportSummarySchema = z.object({
  reportNo: z.number(),
  type: serverTarget,
  preview: z.object({
    text: z.string().nullish(),
    bundleTitle: z.string().nullish(),
    photoCount: z.number().nullish(),
    introduction: z.string().nullish(),
  }),
  authorMemberId: z.number().nullish(),
  authorNickname: z.string().nullish(),
  authorWithdrawn: z.boolean(),
  bunchName: z.string().nullish(),
  reason: serverReason,
  reportCount: z.number(),
  status: serverStatus,
  latestReportedAt: z.string(),
  deleted: z.boolean(),
}) satisfies z.ZodType<ApiContract<Schemas['ReportSummary']>>;

export const reportListSchema = z.object({
  items: z.array(reportSummarySchema),
  totalCount: z.number(),
  // 명세는 상태 4개, Swagger는 자유 키. 빠진 상태는 0으로 봄
  statusCounts: z.record(z.string(), z.number()),
  page: z.number(),
  size: z.number(),
}) satisfies z.ZodType<ApiContract<Schemas['AdminReportListResponse']>>;

export const pendingCountSchema = z.object({
  count: z.number(),
}) satisfies z.ZodType<ApiContract<Schemas['AdminPendingReportResponse']>>;

export const reportEntrySchema = z.object({
  reportNo: z.number(),
  reason: serverReason,
  detail: z.string().nullish(),
  reporterBunchName: z.string().nullish(),
  reporterNickname: z.string().nullish(),
  reporterWithdrawn: z.boolean(),
  reportedAt: z.string(),
  status: serverStatus,
  reviewedAt: z.string().nullish(),
}) satisfies z.ZodType<ApiContract<Schemas['ReportEntry']>>;

export const moderationEntrySchema = z.object({
  action: serverModerationAction,
  reason: serverReason.nullish(),
  memo: z.string().nullish(),
  period: serverSuspension.shape.period.nullish(),
  createdAt: z.string(),
}) satisfies z.ZodType<ApiContract<Schemas['ModerationEntry']>>;

// 화면이 날짜를 그리는 필드(발행일·작성일·개설일)는 계약상 선택이어도 필수로 받음. 없으면 날짜를 그릴 수 없어 계약 위반으로 알림
export const bundleTargetSchema = z.object({
  title: z.string().nullish(),
  bunchName: z.string().nullish(),
  bunchImageUrl: z.string().nullish(),
  publishedAt: z.string(),
  participantNicknames: z.array(z.string()),
  photoCount: z.number().nullish(),
  thumbnailUrls: z.array(z.string()),
  hidden: z.boolean(),
  suspension: serverSuspension.nullish(),
}) satisfies z.ZodType<ApiContract<Schemas['AdminBundleTarget']>>;

export const commentSchema = z.object({
  type: serverTarget,
  authorMemberId: z.number().nullish(),
  authorNickname: z.string().nullish(),
  authorWithdrawn: z.boolean(),
  authorImageUrl: z.string().nullish(),
  bunchName: z.string().nullish(),
  createdAt: z.string(),
  content: z.string().nullish(),
  reported: z.boolean(),
  deleted: z.boolean(),
  hidden: z.boolean(),
}) satisfies z.ZodType<ApiContract<Schemas['AdminComment']>>;

export const commentTargetSchema = z.object({
  bundle: z.object({
    title: z.string().nullish(),
    bunchName: z.string().nullish(),
    publishedAt: z.string(),
  }),
  comments: z.array(commentSchema),
  otherReplyCount: z.number().nullish(),
  authorSuspension: serverSuspension.nullish(),
}) satisfies z.ZodType<ApiContract<Schemas['AdminCommentTarget']>>;

export const bunchTargetSchema = z.object({
  name: z.string().nullish(),
  imageUrl: z.string().nullish(),
  visibility: z.string().nullish(),
  introduction: z.string().nullish(),
  createdAt: z.string(),
  memberCount: z.number().nullish(),
  bundleCount: z.number().nullish(),
  followerCount: z.number().nullish(),
  blockedByCount: z.number().nullish(),
  mainAdminNickname: z.string().nullish(),
  suspension: serverSuspension.nullish(),
}) satisfies z.ZodType<ApiContract<Schemas['AdminBunchTarget']>>;

export const accumulationSchema = z.object({
  count: z.number(),
  threshold: z.number(),
  recent: z.array(
    z.object({
      processedAt: z.string(),
      type: serverTarget,
      title: z.string().nullish(),
      text: z.string().nullish(),
      action: serverModerationAction,
      memo: z.string().nullish(),
    }),
  ),
  moreCount: z.number(),
}) satisfies z.ZodType<ApiContract<Schemas['AdminAccumulation']>>;

export const reportDetailSchema = z.object({
  reportNo: z.number(),
  type: serverTarget,
  status: serverStatus,
  reportCount: z.number(),
  receivedCount: z.number(),
  unhandledCount: z.number(),
  deleted: z.boolean(),
  latestReport: reportEntrySchema,
  actions: z.array(moderationEntrySchema),
  bundle: bundleTargetSchema.nullish(),
  comment: commentTargetSchema.nullish(),
  bunch: bunchTargetSchema.nullish(),
  suspensionCount: z.number().nullish(),
  accumulation: accumulationSchema.nullish(),
}) satisfies z.ZodType<ApiContract<Schemas['AdminReportDetailResponse']>>;

export const reportHistorySchema = z.object({
  reports: z.array(reportEntrySchema),
}) satisfies z.ZodType<ApiContract<Schemas['AdminReportHistoryResponse']>>;

export const suspensionPreviewSchema = z.object({
  bulkCount: z.number(),
}) satisfies z.ZodType<ApiContract<Schemas['AdminSuspensionPreviewResponse']>>;

// 계약 미연결: 처리·숨김 해제 응답은 data가 없음(ApiResponseUnit). 본문은 쓰지 않고 성공 envelope인지만 봄
export const emptySchema = z.unknown();
