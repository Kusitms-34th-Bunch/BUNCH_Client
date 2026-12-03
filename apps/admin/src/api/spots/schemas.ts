// 번치 스팟 API 응답 스키마. 서버 모양 그대로 zod로 검사하고 생성 타입과 satisfies로 묶음(data-layer.md). 화면 값 변환은 mappers.ts
// 성과(performance)·목록 콕·숨김 번치 수는 API 명세에만 있고 Swagger에 아직 없음(백엔드 작업 중) → nullish로 받음

import type { components } from '@app/api-core/generated';
import { type ApiContract } from '@app/api-core';
import { z } from 'zod';

type Schemas = components['schemas'];

/** 노출 상태(임시 저장·노출 예정·노출 중·종료) */
export const serverSpotStatus = z.enum(['DRAFT', 'SCHEDULED', 'LIVE', 'ENDED']);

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
  startDate: z.string().nullish(),
  endDate: z.string().nullish(),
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

// API 명세에만 있음(계약 미연결). 1시간마다 집계, 첫 집계 전에는 수가 0
const performanceSchema = z.object({
  impressions: z.number(),
  kokBunches: z.number(),
  clicks: z.number(),
  hiddenBunches: z.number(),
});

export const spotDetailSchema = z.object({
  id: z.number(),
  status: serverSpotStatus,
  name: z.string().nullish(),
  introduction: z.string().nullish(),
  tags: z.array(z.string()),
  locationGuide: z.string().nullish(),
  externalLink: z.string().nullish(),
  place: placeSchema.nullish(),
  startDate: z.string().nullish(),
  endDate: z.string().nullish(),
  photoUrl: z.string().nullish(),
  createdAt: z.string(),
  updatedAt: z.string(),
  changes: z.array(changeSchema),
  performance: performanceSchema.nullish(),
}) satisfies z.ZodType<ApiContract<Schemas['AdminSpotResponse']>>;

// 저장(임시 저장·등록·수정) 응답은 ID만 검사. 명세 표에는 changes·performance가 없고 Swagger는 changes가 필수라
// 둘 중 어느 모양으로 와도 저장 성공을 실패로 보지 않게 함(상세는 저장 뒤 다시 받음)
export const savedSpotSchema = z.object({ id: z.number() });

// 계약 미연결: 노출 중지 응답은 data가 없음(ApiResponseUnit). 본문은 쓰지 않고 성공 envelope인지만 봄
export const emptySchema = z.unknown();
