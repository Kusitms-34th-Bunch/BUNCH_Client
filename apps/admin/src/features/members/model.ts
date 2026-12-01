import type { ColorBadgeColor } from '@app/design-system';
import type {
  BunchRole,
  MemberStatus,
  ReportReason,
  ReportStatus,
  ReportTarget,
  SignupProvider,
} from '@/api/members';

// 서버 요청·응답 모양은 `src/api/members.ts`가 소유, 이 파일은 화면 문구·색·상수만(features → api 한 방향)
export { REPORT_REASONS, REPORT_STATUSES } from '@/api/members';
export type {
  BunchRole,
  HistoryItem,
  MemberDetail,
  MemberRow,
  MembersParams,
  MembersResult,
  MemberStatus,
  ReportItem,
  ReportReason,
  ReportStatus,
  ReportTarget,
  SignupProvider,
  SuspendInput,
  Suspension,
  SuspensionPeriod,
} from '@/api/members';

export const REPORT_STATUS_LABEL: Record<ReportStatus, string> = {
  received: '접수',
  reviewing: '검토 중',
  actioned: '조치',
  dismissed: '기각',
};

// Figma: 접수 주황, 검토 중 brand, 조치 초록(조치 탭 목록), 기각은 Figma에 없어 회색(members.spec.md 「확인할 항목」)
export const REPORT_STATUS_COLOR: Record<ReportStatus, ColorBadgeColor> = {
  received: 'orange',
  reviewing: 'brand',
  actioned: 'green',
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

/** 창이 낮아도 한 페이지에 보여 줄 최소 행 수(그보다 낮으면 화면 스크롤) */
export const MIN_ROWS_PER_PAGE = 5;
/** 내부 메모 최대 글자 수(9.2.8 로직 3) */
export const MEMO_MAX_LENGTH = 200;
