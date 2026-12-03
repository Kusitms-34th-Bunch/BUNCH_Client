import type { components } from '@app/api-core/generated';
import { type ApiContract } from '@app/api-core';
import { z } from 'zod';
import {
  serverModerationAction,
  serverPeriod,
  serverReason,
  serverStatus,
  serverTarget,
} from '../serverValues';

type Schemas = components['schemas'];

const serverAccountStatus = z.enum(['SUSPENDED', 'NORMAL', 'WITHDRAWN']);
const serverReleaseType = z.enum(['ADMIN', 'EXPIRED']);

const tabCountsSchema = z.object({
  members: z.number(),
  bunches: z.number(),
}) satisfies z.ZodType<ApiContract<Schemas['AdminSuspensionTabCounts']>>;

export const suspendedMemberSchema = z.object({
  memberId: z.number(),
  nickname: z.string().nullish(),
  bunchName: z.string().nullish(),
  otherBunchCount: z.number(),
  accountStatus: serverAccountStatus,
  startedAt: z.string(),
  reason: serverReason.nullish(),
  period: serverPeriod,
  endsAt: z.string().nullish(),
  releasedAt: z.string().nullish(),
}) satisfies z.ZodType<ApiContract<Schemas['AdminSuspendedMember']>>;

export const memberListSchema = z.object({
  items: z.array(suspendedMemberSchema),
  totalCount: z.number(),
  tabCounts: tabCountsSchema,
  page: z.number(),
  size: z.number(),
}) satisfies z.ZodType<ApiContract<Schemas['AdminSuspendedMemberListResponse']>>;

export const suspendedBunchSchema = z.object({
  bunchId: z.number(),
  name: z.string().nullish(),
  adminNickname: z.string().nullish(),
  status: serverAccountStatus,
  deleted: z.boolean(),
  startedAt: z.string(),
  reason: serverReason.nullish(),
  period: serverPeriod,
  endsAt: z.string().nullish(),
  releasedAt: z.string().nullish(),
}) satisfies z.ZodType<ApiContract<Schemas['AdminSuspendedBunch']>>;

export const bunchListSchema = z.object({
  items: z.array(suspendedBunchSchema),
  totalCount: z.number(),
  tabCounts: tabCountsSchema,
  page: z.number(),
  size: z.number(),
}) satisfies z.ZodType<ApiContract<Schemas['AdminSuspendedBunchListResponse']>>;

const reportCountsSchema = z.object({
  total: z.number(),
  actioned: z.number(),
  dismissed: z.number(),
  duplicate: z.number(),
  selfDeleted: z.number(),
}) satisfies z.ZodType<ApiContract<Schemas['AdminReceivedCounts']>>;

export const receivedReportSchema = z.object({
  reportNo: z.number(),
  type: serverTarget,
  status: serverStatus,
  content: z.string().nullish(),
  reason: serverReason,
  reporterBunchName: z.string().nullish(),
  reporterNickname: z.string().nullish(),
  reporterWithdrawn: z.boolean(),
  reportedAt: z.string(),
  processedAt: z.string().nullish(),
  result: z
    .enum([
      'HIDDEN',
      'DELETED',
      'SUSPENDED',
      'SUSPENDED_BULK',
      'DISMISSED',
      'AUTHOR_DELETED',
      'AUTHOR_WITHDRAWN',
    ])
    .nullish(),
  period: serverPeriod.nullish(),
}) satisfies z.ZodType<ApiContract<Schemas['AdminReceivedReport']>>;

// 번치 번들 신고 내역에만 옴. 정지 이력이 없는 번치도 신고 내역 위 요약을 그릴 수 있게(2026-12-03 백엔드 추가)
const receivedBunchSchema = z.object({
  bunchId: z.number(),
  name: z.string().nullish(),
  status: z.enum(['SUSPENDED', 'NORMAL', 'WITHDRAWN']),
  deleted: z.boolean(),
  adminNickname: z.string().nullish(),
  memberCount: z.number(),
}) satisfies z.ZodType<ApiContract<Schemas['AdminReceivedBunch']>>;

export const receivedReportListSchema = z.object({
  items: z.array(receivedReportSchema),
  totalCount: z.number(),
  // 명세는 상태 4개, Swagger는 자유 키. 빠진 상태는 0으로 봄
  statusCounts: z.record(z.string(), z.number()),
  nextCursor: z.string().nullish(),
  bunch: receivedBunchSchema.nullish(),
}) satisfies z.ZodType<ApiContract<Schemas['AdminReceivedReportListResponse']>>;

export const suspensionEventSchema = z.object({
  processedAt: z.string(),
  type: serverModerationAction,
  period: serverPeriod.nullish(),
  reason: serverReason.nullish(),
  releaseType: serverReleaseType.nullish(),
}) satisfies z.ZodType<ApiContract<Schemas['AdminSuspensionEvent']>>;

export const lastSuspensionSchema = z.object({
  startedAt: z.string(),
  endsAt: z.string().nullish(),
  period: serverPeriod,
  reason: serverReason.nullish(),
  releasedAt: z.string().nullish(),
  releaseType: serverReleaseType.nullish(),
}) satisfies z.ZodType<ApiContract<Schemas['AdminLastSuspension']>>;

export const memberDetailSchema = z.object({
  memberId: z.number(),
  nickname: z.string().nullish(),
  profileImageUrl: z.string().nullish(),
  provider: z.string().nullish(),
  accountStatus: serverAccountStatus,
  lastSuspension: lastSuspensionSchema,
  suspensionCount: z.number(),
  reportCounts: reportCountsSchema,
  bunches: z.array(
    z.object({
      bunchId: z.number(),
      name: z.string(),
      role: z.enum(['OWNER', 'CO_OWNER', 'MEMBER']),
    }),
  ),
  latestReport: receivedReportSchema.nullish(),
  history: z.array(suspensionEventSchema),
}) satisfies z.ZodType<ApiContract<Schemas['AdminMemberDetailResponse']>>;

export const bunchDetailSchema = z.object({
  bunchId: z.number(),
  name: z.string().nullish(),
  imageUrl: z.string().nullish(),
  createdAt: z.string().nullish(),
  status: serverAccountStatus,
  deleted: z.boolean(),
  adminNickname: z.string().nullish(),
  memberCount: z.number(),
  lastSuspension: lastSuspensionSchema.extend({ cumulativeCount: z.number().nullish() }),
  suspensionCount: z.number(),
  reportCounts: reportCountsSchema,
  latestReport: receivedReportSchema.nullish(),
  history: z.array(suspensionEventSchema),
}) satisfies z.ZodType<ApiContract<Schemas['AdminBunchDetailResponse']>>;

// 계약 미연결: 정지 해제 응답은 data가 없음(ApiResponseUnit). 본문은 쓰지 않고 성공 envelope인지만 봄
export const emptySchema = z.unknown();
