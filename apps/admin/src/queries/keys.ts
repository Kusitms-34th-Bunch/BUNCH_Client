import type { BunchesParams } from '@/api/bunches';
import type { MembersParams } from '@/api/members';
import type { ReportsParams } from '@/api/reports';
import type { SuspensionStatus } from '@/api/types';

/**
 * 어드민 query key(리소스 단위, 한 파일)
 * 여러 화면이 같은 서버 데이터를 보므로 한 리소스를 바꾼 mutation이 다른 리소스의 갱신 범위도 정할 수 있게 모음
 */

/** 신고(목록·「접수」 건수·상세를 나눠 갱신 범위를 정할 수 있음) */
export const reportsKeys = {
  all: ['reports'] as const,
  lists: () => [...reportsKeys.all, 'list'] as const,
  list: (params: ReportsParams) => [...reportsKeys.lists(), params] as const,
  pendingCount: () => [...reportsKeys.all, 'pending-count'] as const,
  details: () => [...reportsKeys.all, 'detail'] as const,
  detail: (id: string) => [...reportsKeys.details(), id] as const,
};

/** 정지 대상 회원·번치(목록·상세·탭 건수를 나눠 갱신 범위를 정할 수 있음) */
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
