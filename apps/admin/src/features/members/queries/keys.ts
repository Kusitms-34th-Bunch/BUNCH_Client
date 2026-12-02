import type { BunchesParams } from '@/api/bunches';
import type { MembersParams } from '@/api/members';
import type { SuspensionStatus } from '@/api/types';

/** 회원・번치 관리 query key(목록·상세·탭 건수를 나눠 갱신 범위를 정할 수 있음) */
export const suspensionKeys = {
  all: ['suspensions'] as const,
  countsAll: () => [...suspensionKeys.all, 'counts'] as const,
  counts: (status: SuspensionStatus) => [...suspensionKeys.countsAll(), status] as const,
  members: () => [...suspensionKeys.all, 'members'] as const,
  memberList: (params: MembersParams) => [...suspensionKeys.members(), 'list', params] as const,
  memberDetail: (id: string) => [...suspensionKeys.members(), 'detail', id] as const,
  bunches: () => [...suspensionKeys.all, 'bunches'] as const,
  bunchList: (params: BunchesParams) => [...suspensionKeys.bunches(), 'list', params] as const,
  bunchDetail: (id: string) => [...suspensionKeys.bunches(), 'detail', id] as const,
};
