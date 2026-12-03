// 성과·목록 콕·숨김 번치 수는 API 명세에만 있고 Swagger에 아직 없어 nullish 처리

import type { components } from '@app/api-core/generated';
import { type ApiContract } from '@app/api-core';
import { z } from 'zod';

type Schemas = components['schemas'];

export const serverSpotStatus = z.enum(['DRAFT', 'SCHEDULED', 'LIVE', 'ENDED']);

// 노출 기간은 한국 시간 날짜(「YYYY-MM-DD」). 화면이 문자열을 그대로 날짜로 읽으므로 형식을 경계에서 검사
const spotDate = z.iso.date().nullish();

const tabCountsSchema = z.object({
  all: z.number(),
  live: z.number(),
  scheduled: z.number(),
  draft: z.number(),
  ended: z.number(),
}) satisfies z.ZodType<ApiContract<Schemas['AdminSpotTabCounts']>>;

export const spotListItemSchema = z.object({
  id: z.number(),
  status: serverSpotStatus,
  name: z.string().nullish(),
  introduction: z.string().nullish(),
  photoUrl: z.string().nullish(),
  locationGuide: z.string().nullish(),
  startDate: spotDate,
  endDate: spotDate,
  createdAt: z.string(),
  // API 명세에만 있음(1시간마다 집계, 임시 저장·노출 예정은 null)
  kokBunches: z.number().nullish(),
  hiddenBunches: z.number().nullish(),
}) satisfies z.ZodType<ApiContract<Schemas['AdminSpotListItem']>>;

export const spotListSchema = z.object({
  items: z.array(spotListItemSchema),
  totalCount: z.number(),
  tabCounts: tabCountsSchema,
  page: z.number(),
  size: z.number(),
}) satisfies z.ZodType<ApiContract<Schemas['AdminSpotListResponse']>>;

const placeSchema = z.object({
  provider: z.string(),
  externalId: z.string(),
  name: z.string(),
  address: z.string().nullish(),
}) satisfies z.ZodType<ApiContract<Schemas['PlaceDetails']>>;

const changeSchema = z.object({
  changedAt: z.string(),
  type: z.enum(['EDIT']),
  content: z.string(),
}) satisfies z.ZodType<ApiContract<Schemas['AdminSpotChange']>>;

// 1시간마다 집계(API 명세 「어드민 번치 스팟 상세 조회」). 첫 집계 전에는 수가 0이고 날짜·비율·집계 시각이 null
// 비율은 퍼센트 값(1.5 = 1.5%)
const performanceSchema = z.object({
  startDate: z.iso.date().nullish(),
  lastDate: z.iso.date().nullish(),
  elapsedDays: z.number().nullish(),
  impressions: z.number(),
  dailyAverageImpressions: z.number().nullish(),
  kokBunches: z.number(),
  kokRate: z.number().nullish(),
  clicks: z.number(),
  clickRate: z.number().nullish(),
  hiddenBunches: z.number(),
  hiddenRate: z.number().nullish(),
  aggregatedAt: z.string().nullish(),
}) satisfies z.ZodType<ApiContract<Schemas['AdminSpotPerformance']>>;

export const spotDetailSchema = z.object({
  id: z.number(),
  status: serverSpotStatus,
  name: z.string().nullish(),
  introduction: z.string().nullish(),
  tags: z.array(z.string()),
  locationGuide: z.string().nullish(),
  externalLink: z.string().nullish(),
  place: placeSchema.nullish(),
  startDate: spotDate,
  endDate: spotDate,
  photoUrl: z.string().nullish(),
  createdAt: z.string(),
  updatedAt: z.string(),
  changes: z.array(changeSchema),
  performance: performanceSchema.nullish(),
}) satisfies z.ZodType<ApiContract<Schemas['AdminSpotResponse']>>;

// 명세와 Swagger의 저장 응답 모양이 달라 ID만 검사(상세는 저장 뒤 재조회)
export const savedSpotSchema = z.object({ id: z.number() });

// 계약 미연결: 노출 중지 응답은 data가 없음(ApiResponseUnit). 본문은 쓰지 않고 성공 envelope인지만 봄
export const emptySchema = z.unknown();
