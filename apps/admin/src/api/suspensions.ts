// TODO(API 연결 전 임시, #661): 탭 건수 API가 나오면 본문만 실제 요청으로 교체
import type { SuspensionStatus } from './types';
import { countFakeBunches } from './bunches';
import { wait } from './fake';
import { countFakeMembers } from './members';

/** 회원・번치 관리 탭 옆 건수(지금 상태 필터 기준, 화면설계서 6-1) */
export type SuspensionCounts = { members: number; bunches: number };

export async function getSuspensionCounts(
  status: SuspensionStatus,
  signal?: AbortSignal,
): Promise<SuspensionCounts> {
  await wait(signal);
  return { members: countFakeMembers(status), bunches: countFakeBunches(status) };
}
