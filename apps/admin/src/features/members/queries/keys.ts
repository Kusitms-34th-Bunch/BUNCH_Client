import type { MembersParams } from '../model';

/** 회원 query key(목록은 lists 아래, 상세는 details 아래라 갱신 범위를 나눌 수 있음) */
export const membersKeys = {
  all: ['members'] as const,
  lists: () => [...membersKeys.all, 'list'] as const,
  list: (params: MembersParams) => [...membersKeys.lists(), params] as const,
  details: () => [...membersKeys.all, 'detail'] as const,
  detail: (id: string) => [...membersKeys.details(), id] as const,
};
