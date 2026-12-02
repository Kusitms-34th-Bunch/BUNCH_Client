import type { SpotsParams } from './types';

/** 번치 스팟(목록·상세를 나눠 갱신 범위를 정할 수 있음) */
export const spotsKeys = {
  all: ['spots'] as const,
  lists: () => [...spotsKeys.all, 'list'] as const,
  list: (params: SpotsParams) => [...spotsKeys.lists(), params] as const,
  details: () => [...spotsKeys.all, 'detail'] as const,
  detail: (id: string) => [...spotsKeys.details(), id] as const,
};
