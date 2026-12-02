import type { ColorBadgeColor } from '@app/design-system';
import type { BunchStatus } from '@/api/bunches';
import type { MemberStatus, SignupProvider } from '@/api/members';
import type { BunchRole } from '@/api/types';

// 서버 요청·응답 모양은 `src/api`가 소유, 이 파일은 화면 문구·색·상수만(features → api 한 방향)
export { REPORT_REASONS, REPORT_STATUSES } from '@/api/types';
export {
  REPORT_REASON_LABEL,
  REPORT_STATUS_COLOR,
  REPORT_STATUS_LABEL,
  TARGET_LABEL,
} from '@/lib/reportLabels';

/** 회원・번치 관리 탭 */
export const SUSPENSION_TABS = ['members', 'bunches'] as const;
export type SuspensionTab = (typeof SUSPENSION_TABS)[number];

export const SUSPENSION_TAB_LABEL: Record<SuspensionTab, string> = {
  members: '회원',
  bunches: '번치',
};

export const MEMBER_STATUS_LABEL: Record<MemberStatus, string> = {
  active: '정상',
  suspended: '정지',
  withdrawn: '탈퇴',
};

// Figma 가입 상태 Badge: 정상 brand, 정지 pink, 탈퇴 회색
export const MEMBER_STATUS_COLOR: Record<MemberStatus, ColorBadgeColor> = {
  active: 'brand',
  suspended: 'pink',
  withdrawn: 'gray',
};

export const BUNCH_STATUS_LABEL: Record<BunchStatus, string> = {
  active: '정상',
  suspended: '정지',
};

export const BUNCH_STATUS_COLOR: Record<BunchStatus, ColorBadgeColor> = {
  active: 'brand',
  suspended: 'pink',
};

export const PROVIDER_LABEL: Record<SignupProvider, string> = {
  kakao: '카카오',
  google: 'Google',
  apple: 'Apple',
};

export const ROLE_LABEL: Record<BunchRole, string> = {
  owner: '관리자',
  admin: '관리자',
  member: '멤버',
};

/** 창이 낮아도 한 페이지에 보여 줄 최소 행 수(그보다 낮으면 화면 스크롤, 2026-12-02 사용자 결정으로 5→4) */
export const MIN_ROWS_PER_PAGE = 4;
