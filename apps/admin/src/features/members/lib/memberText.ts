import { PROVIDER_LABEL, type MemberDetail, type SuspensionPeriod } from '../model';

/** 「회원 ID {ID} ・ {가입 방식} 가입」 */
export const memberIdLine = (member: MemberDetail) =>
  `회원 ID ${member.id} ・ ${PROVIDER_LABEL[member.provider]} 가입`;

/** 이용 정지 버튼 문구(9.2.10), 기간을 고르기 전에는 7일 문구 */
export const suspendLabel = (period: SuspensionPeriod | null) =>
  period === 'permanent' ? '영구 정지하기' : `${period ?? 7}일 정지하기`;
