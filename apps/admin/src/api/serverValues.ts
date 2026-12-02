// 여러 도메인이 함께 쓰는 서버 값 ↔ 화면 값 변환(신고 사유·처리 상태·대상 유형·정지 기간). 도메인 api·schemas·mappers만 씀

import type { components } from '@app/api-core/generated';
import { z } from 'zod';
import {
  REPORT_STATUSES,
  type ReportReason,
  type ReportStatus,
  type ReportTarget,
  type SuspensionPeriod,
} from './types';

type Schemas = components['schemas'];
type ServerReason = Schemas['ReportEntry']['reason'];
type ServerStatus = Schemas['ReportSummary']['status'];
type ServerTarget = Schemas['ReportSummary']['type'];
type ServerPeriod = Schemas['AdminSuspension']['period'];

const invert = <K extends string, V extends string>(map: Record<K, V>) =>
  Object.fromEntries(Object.entries(map).map(([key, value]) => [value, key])) as Record<V, K>;

const REASON_TO_SERVER: Record<ReportReason, ServerReason> = {
  spam: 'SPAM',
  inappropriate: 'INAPPROPRIATE',
  harassment: 'HARASSMENT',
  privacy: 'PERSONAL_INFORMATION',
  etc: 'OTHER',
};
const STATUS_TO_SERVER: Record<ReportStatus, ServerStatus> = {
  received: 'RECEIVED',
  reviewing: 'REVIEWING',
  actioned: 'ACTIONED',
  dismissed: 'DISMISSED',
};
const TARGET_TO_SERVER: Record<ReportTarget, ServerTarget> = {
  bundle: 'BUNDLE',
  comment: 'COMMENT',
  reply: 'REPLY',
  bunch: 'BUNCH',
};
const PERIOD_TO_SERVER: Record<`${SuspensionPeriod}`, ServerPeriod> = {
  '7': 'DAYS_7',
  '30': 'DAYS_30',
  permanent: 'PERMANENT',
};
const PERIOD_FROM_SERVER: Record<ServerPeriod, SuspensionPeriod> = {
  DAYS_7: 7,
  DAYS_30: 30,
  PERMANENT: 'permanent',
};

export const reasonToServer = (reason: ReportReason) => REASON_TO_SERVER[reason];
export const statusToServer = (status: ReportStatus) => STATUS_TO_SERVER[status];
export const targetToServer = (target: ReportTarget) => TARGET_TO_SERVER[target];
export const periodToServer = (period: SuspensionPeriod) => PERIOD_TO_SERVER[`${period}`];
export const periodFromServer = (period: ServerPeriod) => PERIOD_FROM_SERVER[period];

const REASON_FROM_SERVER = invert(REASON_TO_SERVER);
const STATUS_FROM_SERVER = invert(STATUS_TO_SERVER);
const TARGET_FROM_SERVER = invert(TARGET_TO_SERVER);

export const reasonFromServer = (reason: ServerReason) => REASON_FROM_SERVER[reason];
export const statusFromServer = (status: ServerStatus) => STATUS_FROM_SERVER[status];
export const targetFromServer = (target: ServerTarget) => TARGET_FROM_SERVER[target];

/** 서버 상태별 건수(키는 대문자, 명세는 4개·Swagger는 자유 키) → 화면 상태별 건수. 빠진 상태는 0 */
export const statusCountsFromServer = (counts: Record<string, number>) =>
  Object.fromEntries(
    REPORT_STATUSES.map((status) => [status, counts[STATUS_TO_SERVER[status]] ?? 0]),
  ) as Record<ReportStatus, number>;

/** 서버 enum 스키마(생성 타입과 같은 값). 스키마는 서버 모양 그대로 검사하고 화면 값 변환은 위 함수가 함(생성 타입과 satisfies로 묶으려고) */
export const serverReason = z.enum([
  'SPAM',
  'INAPPROPRIATE',
  'HARASSMENT',
  'PERSONAL_INFORMATION',
  'OTHER',
]);
export const serverStatus = z.enum(['RECEIVED', 'REVIEWING', 'ACTIONED', 'DISMISSED']);
export const serverTarget = z.enum(['BUNDLE', 'COMMENT', 'REPLY', 'BUNCH']);
export const serverPeriod = z.enum(['DAYS_7', 'DAYS_30', 'PERMANENT']);

/** 처리 이력·누적 신고의 조치 종류(생성 타입 `ModerationEntry.action`) */
export const serverModerationAction = z.enum([
  'HIDE',
  'UNHIDE',
  'DELETE',
  'DISMISS',
  'AUTHOR_DELETED',
  'AUTHOR_WITHDRAWN',
  'SUSPEND',
  'SUSPEND_BULK',
  'SUSPEND_RELEASE',
]);
export type ServerModerationAction = z.infer<typeof serverModerationAction>;

/** 이용 정지 상태(`AdminSuspension`). 있으면 지금 정지 중, 영구는 종료 일시 없음 */
export const serverSuspension = z.object({
  period: serverPeriod,
  startedAt: z.string(),
  endsAt: z.string().nullish(),
});

// 생성 타입의 enum과 위 스키마 값이 양쪽으로 같은지 컴파일 때 확인(ApiContract는 스키마가 더 좁아도 통과시켜, 서버에 값이 늘면 응답 전체가 계약 위반이 됨)
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const assertSame = <T extends true>(_check?: T) => undefined;
assertSame<Same<ServerReason, z.infer<typeof serverReason>>>();
assertSame<Same<ServerStatus, z.infer<typeof serverStatus>>>();
assertSame<Same<ServerTarget, z.infer<typeof serverTarget>>>();
assertSame<Same<ServerPeriod, z.infer<typeof serverPeriod>>>();
assertSame<Same<Schemas['ModerationEntry']['action'], ServerModerationAction>>();
