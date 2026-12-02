import type { ColorBadgeColor } from '@app/design-system';
import type { BunchStatus } from '@/api/bunches';
import type { MemberStatus, SignupProvider } from '@/api/members';
import type { BunchRole, ReportReason, ReportStatus, ReportTarget } from '@/api/types';

// 서버 요청·응답 모양은 `src/api`가 소유, 이 파일은 화면 문구·색·상수만(features → api 한 방향)
export { REPORT_REASONS, REPORT_STATUSES } from '@/api/types';

/** 회원・번치 관리 탭 */
export const SUSPENSION_TABS = ['members', 'bunches'] as const;
export type SuspensionTab = (typeof SUSPENSION_TABS)[number];

export const SUSPENSION_TAB_LABEL: Record<SuspensionTab, string> = {
  members: '회원',
  bunches: '번치',
};

export const REPORT_STATUS_LABEL: Record<ReportStatus, string> = {
  received: '접수',
  reviewing: '검토 중',
  actioned: '조치',
  dismissed: '기각',
};

// Figma: 접수·조치 주황(회원 신고 내역 카드), 검토 중 brand, 기각은 Figma에 없어 회색
export const REPORT_STATUS_COLOR: Record<ReportStatus, ColorBadgeColor> = {
  received: 'orange',
  reviewing: 'brand',
  actioned: 'orange',
  dismissed: 'gray',
};

export const REPORT_REASON_LABEL: Record<ReportReason, string> = {
  spam: '스팸',
  inappropriate: '음란・부적절한 내용',
  harassment: '괴롭힘・욕설',
  privacy: '개인정보 노출',
  etc: '기타',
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

export const TARGET_LABEL: Record<ReportTarget, string> = {
  bundle: '번들',
  comment: '댓글',
  reply: '답글',
  bunch: '번치',
};

export const ROLE_LABEL: Record<BunchRole, string> = {
  owner: '관리자',
  admin: '관리자',
  member: '멤버',
};

/** 창이 낮아도 한 페이지에 보여 줄 최소 행 수(그보다 낮으면 화면 스크롤, 2026-12-02 사용자 결정으로 5→4) */
export const MIN_ROWS_PER_PAGE = 4;
