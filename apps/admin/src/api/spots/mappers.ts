// 번치 스팟 API 응답(서버 값) → 화면 타입 변환과 저장 요청 값 만들기. 요청은 api.ts, 스키마는 schemas.ts

import type { components } from '@app/api-core/generated';
import type { z } from 'zod';
import { newestFirst } from '@/lib/date';
import type { serverSpotStatus, spotDetailSchema, spotListItemSchema } from './schemas';
import type { SpotDetail, SpotInput, SpotMetrics, SpotRow, SpotStatus } from './types';

const STATUS: Record<z.infer<typeof serverSpotStatus>, SpotStatus> = {
  LIVE: 'active',
  SCHEDULED: 'scheduled',
  DRAFT: 'draft',
  ENDED: 'ended',
};

// 서버는 한국 시간 날짜(YYYY-MM-DD)로 주고 시작일 00:00부터 종료일 23:59까지 노출함(API 명세)
const KST = '+09:00';
const startOf = (date: string | null | undefined) => (date ? `${date}T00:00:00${KST}` : null);
const endOf = (date: string | null | undefined) => (date ? `${date}T23:59:00${KST}` : null);

// 노출된 적이 있는 상태(노출 중·종료)만 성과가 있음. 노출 예정·임시 저장은 없음(서버도 null)
const hasPerformance = (status: SpotStatus) => status === 'active' || status === 'ended';

export const toSpotRow = (item: z.infer<typeof spotListItemSchema>): SpotRow => {
  const status = STATUS[item.status];
  // 노출 중·종료인데 비어 오면 상세 성과와 같게 0(API 명세 「첫 집계 전에는 수가 0」)
  const count = (value: number | null | undefined) =>
    hasPerformance(status) ? (value ?? 0) : null;
  return {
    id: String(item.id),
    name: item.name ?? '',
    intro: item.introduction ?? '',
    locationGuide: item.locationGuide ?? '',
    thumbnailUrl: item.photoUrl ?? null,
    status,
    startAt: startOf(item.startDate),
    endAt: endOf(item.endDate),
    pickCount: count(item.kokBunches),
    hiddenCount: count(item.hiddenBunches),
    createdAt: item.createdAt,
  };
};

const ZERO_METRICS: SpotMetrics = { impressions: 0, picks: 0, clicks: 0, hides: 0 };

/**
 * 성과. 노출 예정·임시 저장은 받지 않음(화면은 「노출이 시작되면 성과가 보여요.」)
 * 노출 중·종료인데 비어 오면 0으로 봄(API 명세 「첫 집계 전에는 수가 0」, 성과 필드가 Swagger에 아직 없는 동안도 같음)
 */
const toMetrics = (detail: z.infer<typeof spotDetailSchema>, status: SpotStatus) => {
  if (!hasPerformance(status)) return null;
  const performance = detail.performance;
  if (!performance) return ZERO_METRICS;
  return {
    impressions: performance.impressions,
    picks: performance.kokBunches,
    clicks: performance.clicks,
    hides: performance.hiddenBunches,
  };
};

export const toSpotDetail = (detail: z.infer<typeof spotDetailSchema>): SpotDetail => {
  const status = STATUS[detail.status];
  const metrics = toMetrics(detail, status);
  return {
    id: String(detail.id),
    name: detail.name ?? '',
    intro: detail.introduction ?? '',
    locationGuide: detail.locationGuide ?? '',
    thumbnailUrl: detail.photoUrl ?? null,
    status,
    startAt: startOf(detail.startDate),
    endAt: endOf(detail.endDate),
    pickCount: metrics?.picks ?? null,
    hiddenCount: metrics?.hides ?? null,
    createdAt: detail.createdAt,
    tags: detail.tags,
    place: detail.place
      ? {
          provider: detail.place.provider,
          id: detail.place.externalId,
          name: detail.place.name,
          address: detail.place.address ?? '',
        }
      : null,
    linkUrl: detail.externalLink ?? null,
    metrics,
    // 최신순(신고·회원 처리 이력과 같게 화면에서 다시 정렬). 유형은 수정(EDIT) 하나
    history: newestFirst(detail.changes, (change) => change.changedAt).map((change) => ({
      at: change.changedAt,
      type: '수정',
      detail: change.content,
    })),
  };
};

const emptyToNull = (value: string) => (value === '' ? null : value);

/** 저장 요청의 spot 파트(API 명세 「임시 저장·등록」·「수정」). 빈 값은 null, 수정은 폼 전체를 보냄 */
export const toSpotRequest = (input: SpotInput, mode: 'DRAFT' | 'REGISTER', removePhoto: boolean) =>
  ({
    mode,
    name: emptyToNull(input.name),
    introduction: emptyToNull(input.intro),
    tags: input.tags,
    place: input.place
      ? {
          provider: input.place.provider,
          externalId: input.place.id,
          name: input.place.name,
          address: emptyToNull(input.place.address),
        }
      : null,
    locationGuide: emptyToNull(input.locationGuide),
    externalLink: input.linkUrl,
    startDate: input.startDate,
    endDate: input.endDate,
    removePhoto,
  }) satisfies Record<keyof components['schemas']['AdminSpotRequest'], unknown>;
