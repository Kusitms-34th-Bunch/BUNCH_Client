import type { SpotsParams } from './types';

export const spotsKeys = {
  all: ['spots'] as const,
  lists: () => [...spotsKeys.all, 'list'] as const,
  list: (params: SpotsParams) => [...spotsKeys.lists(), params] as const,
  details: () => [...spotsKeys.all, 'detail'] as const,
  detail: (id: string) => [...spotsKeys.details(), id] as const,
};
