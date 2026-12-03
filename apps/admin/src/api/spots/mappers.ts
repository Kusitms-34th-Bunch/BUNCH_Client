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

// 노출 예정·임시 저장은 성과 없음(서버도 null)
const hasPerformance = (status: SpotStatus) => status === 'active' || status === 'ended';

export const toSpotRow = (item: z.infer<typeof spotListItemSchema>): SpotRow => {
  const status = STATUS[item.status];
  // 비어 오면 0(API 명세 「첫 집계 전에는 수가 0」)
  const count = (value: number | null | undefined) =>
    hasPerformance(status) ? (value ?? 0) : null;
  return {
    id: String(item.id),
    name: item.name ?? '',
    intro: item.introduction ?? '',
    locationGuide: item.locationGuide ?? '',
    thumbnailUrl: item.photoUrl ?? null,
    status,
    startDate: item.startDate ?? null,
    endDate: item.endDate ?? null,
    pickCount: count(item.kokBunches),
    hiddenCount: count(item.hiddenBunches),
    createdAt: item.createdAt,
  };
};

const ZERO_METRICS: SpotMetrics = {
  impressions: 0,
  picks: 0,
  clicks: 0,
  hides: 0,
  dailyAverage: 0,
  pickRate: 0,
  clickRate: 0,
  hideRate: 0,
  period: null,
};

// 비어 오면 0(API 명세 「첫 집계 전에는 수가 0」). 하루평균·비율·기간은 서버가 집계 시점 기준으로 계산한 값
const toMetrics = (detail: z.infer<typeof spotDetailSchema>, status: SpotStatus) => {
  if (!hasPerformance(status)) return null;
  const performance = detail.performance;
  if (!performance) return ZERO_METRICS;
  const { startDate, lastDate, elapsedDays } = performance;
  return {
    impressions: performance.impressions,
    picks: performance.kokBunches,
    clicks: performance.clicks,
    hides: performance.hiddenBunches,
    dailyAverage: performance.dailyAverageImpressions ?? 0,
    pickRate: performance.kokRate ?? 0,
    clickRate: performance.clickRate ?? 0,
    hideRate: performance.hiddenRate ?? 0,
    period:
      startDate && lastDate && elapsedDays != null
        ? { start: startDate, last: lastDate, days: elapsedDays }
        : null,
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
    startDate: detail.startDate ?? null,
    endDate: detail.endDate ?? null,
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
    // 변경 유형은 수정(EDIT) 하나
    history: newestFirst(detail.changes, (change) => change.changedAt).map((change) => ({
      at: change.changedAt,
      type: '수정',
      detail: change.content,
    })),
  };
};

const emptyToNull = (value: string) => (value === '' ? null : value);

/** 저장 요청의 spot 파트. 빈 값은 null, 수정은 폼 전체를 보냄 */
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
