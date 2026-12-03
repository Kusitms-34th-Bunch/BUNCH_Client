import type { ReportsParams } from './types';

export const reportsKeys = {
  all: ['reports'] as const,
  lists: () => [...reportsKeys.all, 'list'] as const,
  list: (params: ReportsParams) => [...reportsKeys.lists(), params] as const,
  pendingCount: () => [...reportsKeys.all, 'pending-count'] as const,
  details: () => [...reportsKeys.all, 'detail'] as const,
  detail: (id: string) => [...reportsKeys.details(), id] as const,
};
