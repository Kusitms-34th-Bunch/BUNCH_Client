import type { ReceivedReportsFilter, SuspensionStatus } from '../types';
import type { BunchesParams, MembersParams } from './types';

export const suspensionKeys = {
  all: ['suspensions'] as const,
  countsAll: () => [...suspensionKeys.all, 'counts'] as const,
  counts: (status: SuspensionStatus) => [...suspensionKeys.countsAll(), status] as const,
  members: () => [...suspensionKeys.all, 'members'] as const,
  memberList: (params: MembersParams) => [...suspensionKeys.members(), 'list', params] as const,
  memberDetail: (id: string) => [...suspensionKeys.members(), 'detail', id] as const,
  /** 커서는 infinite query가 관리 */
  memberReports: (id: string, filter: ReceivedReportsFilter) =>
    [...suspensionKeys.members(), 'reports', id, filter] as const,
  bunches: () => [...suspensionKeys.all, 'bunches'] as const,
  bunchList: (params: BunchesParams) => [...suspensionKeys.bunches(), 'list', params] as const,
  bunchDetail: (id: string) => [...suspensionKeys.bunches(), 'detail', id] as const,
  bunchReports: (id: string, filter: ReceivedReportsFilter) =>
    [...suspensionKeys.bunches(), 'reports', id, filter] as const,
};
