// TODO(API 연결 전 임시, #661): 탭 건수 가짜 요청. API가 나오면 api.ts에 실제 요청을 쓰고 이 파일을 지움
import type { SuspensionStatus } from '../types';
import type { SuspensionCounts } from './types';
import { wait } from '../fake';
import { countFakeBunches } from './fakeBunches';
import { countFakeMembers } from './fakeMembers';

/** 회원・번치 관리 탭 옆 건수(지금 상태 필터 기준, 화면설계서 6-1) */
export async function getSuspensionCounts(
  status: SuspensionStatus,
  signal?: AbortSignal,
): Promise<SuspensionCounts> {
  await wait(signal);
  return { members: countFakeMembers(status), bunches: countFakeBunches(status) };
}
