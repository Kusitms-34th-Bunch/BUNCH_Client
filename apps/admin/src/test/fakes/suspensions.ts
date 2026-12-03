// 테스트 전용 정지 대상(회원·번치) 가짜 서버. 테스트에서 `vi.mock('@/api/suspensions/api', () => import('@/test/fakes/suspensions'))`로 끼움

import type * as RealApi from '@/api/suspensions/api';
import type { SuspensionCounts } from '@/api/suspensions/types';
import type { SuspensionStatus } from '@/api/types';
import { wait } from '@/test/fake';
import {
  countFakeBunches,
  getBunchDetail,
  getBunchReports,
  getBunches,
  removeBunchSuspension,
} from './suspensionBunches';
import {
  countFakeMembers,
  getMemberDetail,
  getMemberReports,
  getMembers,
  removeSuspension,
} from './suspensionMembers';

export { resetFakeBunches } from './suspensionBunches';
export { resetFakeMembers } from './suspensionMembers';
export {
  getBunchDetail,
  getBunchReports,
  getBunches,
  getMemberDetail,
  getMemberReports,
  getMembers,
  removeBunchSuspension,
  removeSuspension,
};

/** 회원・번치 관리 탭 옆 건수(지금 상태 필터 기준) */
export async function getSuspensionCounts(
  status: SuspensionStatus,
  signal?: AbortSignal,
): Promise<SuspensionCounts> {
  await wait(signal);
  return { members: countFakeMembers(status), bunches: countFakeBunches(status) };
}

// 실제 api.ts와 같은 함수 모양인지 컴파일 때 확인(vi.mock 팩토리는 타입 검사를 받지 않음)
const apiShape = {
  getMembers,
  getBunches,
  getSuspensionCounts,
  getMemberDetail,
  getBunchDetail,
  getMemberReports,
  getBunchReports,
  removeSuspension,
  removeBunchSuspension,
} satisfies typeof RealApi;
void apiShape;
