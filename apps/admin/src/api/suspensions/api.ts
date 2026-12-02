// 정지 대상(회원·번치) 요청 함수(React·TanStack Query와 무관). API가 나오면 이 파일에 실제 요청을 쓰고 fake*.ts를 지움
// 지금은 가짜 요청이 구현을 맡음
export { getBunchDetail, getBunches, removeBunchSuspension } from './fakeBunches';
export { getSuspensionCounts } from './fakeCounts';
export { createSuspension, getMemberDetail, getMembers, removeSuspension } from './fakeMembers';
