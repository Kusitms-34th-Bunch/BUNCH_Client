import type { ReceivedReportsFilter, SuspensionStatus } from '../types';
import type { BunchesParams, MembersParams } from './types';

/** 정지 대상 회원·번치(목록·상세·탭 건수를 나눠 갱신 범위를 정할 수 있음) */
export const suspensionKeys = {
  all: ['suspensions'] as const,
  countsAll: () => [...suspensionKeys.all, 'counts'] as const,
  counts: (status: SuspensionStatus) => [...suspensionKeys.countsAll(), status] as const,
  members: () => [...suspensionKeys.all, 'members'] as const,
  memberList: (params: MembersParams) => [...suspensionKeys.members(), 'list', params] as const,
  memberDetail: (id: string) => [...suspensionKeys.members(), 'detail', id] as const,
  /** 회원이 받은 신고 내역(커서는 infinite query가 관리) */
  memberReports: (id: string, filter: ReceivedReportsFilter) =>
    [...suspensionKeys.members(), 'reports', id, filter] as const,
  bunches: () => [...suspensionKeys.all, 'bunches'] as const,
  bunchList: (params: BunchesParams) => [...suspensionKeys.bunches(), 'list', params] as const,
  bunchDetail: (id: string) => [...suspensionKeys.bunches(), 'detail', id] as const,
  /** 번치 번들 신고 내역 */
  bunchReports: (id: string, filter: ReceivedReportsFilter) =>
    [...suspensionKeys.bunches(), 'reports', id, filter] as const,
};
