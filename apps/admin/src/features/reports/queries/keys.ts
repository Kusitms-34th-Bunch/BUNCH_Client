import type { ReportsParams } from '@/api/reports';

/** 신고 query key(목록·「접수」 건수·상세를 나눠 갱신 범위를 정할 수 있음) */
export const reportsKeys = {
  all: ['reports'] as const,
  lists: () => [...reportsKeys.all, 'list'] as const,
  list: (params: ReportsParams) => [...reportsKeys.lists(), params] as const,
  pendingCount: () => [...reportsKeys.all, 'pending-count'] as const,
  details: () => [...reportsKeys.all, 'detail'] as const,
  detail: (id: string) => [...reportsKeys.details(), id] as const,
};
