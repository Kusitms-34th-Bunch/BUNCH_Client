import type { ColorBadgeColor } from '@app/design-system';

// 값 이름은 API가 나오면 서버 코드에 맞춤(members.spec.md 「API 계약」)
export const REPORT_STATUSES = ['received', 'reviewing', 'actioned', 'dismissed'] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const REPORT_REASONS = ['spam', 'inappropriate', 'harassment', 'privacy', 'etc'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export type MemberStatus = 'active' | 'suspended' | 'withdrawn';
export type SignupProvider = 'kakao' | 'google' | 'apple';
export type ReportTarget = 'bundle' | 'comment' | 'reply' | 'bunch';
export type BunchRole = 'owner' | 'admin' | 'member';
/** 정지 기간: 7일·30일·영구 */
export type SuspensionPeriod = 7 | 30 | 'permanent';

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

/** 목록 한 줄(회원 한 명당 한 줄, 9.2.3 로직 2) */
export type MemberRow = {
  id: string;
  nickname: string;
  /** 최근 신고 접수 일시(ISO) */
  receivedAt: string;
  /** 소속 번치 이름, 첫 항목이 신고된 번치 */
  bunchNames: string[];
  memberStatus: MemberStatus;
  /** 가장 최근 신고의 사유 */
  latestReason: ReportReason;
  /** 중복 포함 신고 건수 */
  reportCount: number;
  status: ReportStatus;
};

export type ReportItem = {
  id: string;
  reportedAt: string;
  target: ReportTarget;
  /** 신고 접수 때 저장한 콘텐츠 내용 */
  content: string;
  /** 원본이 그사이 삭제됨 */
  contentDeleted: boolean;
  reason: ReportReason;
  /** 신고가 접수된(신고자가 속한) 번치 */
  reporterBunch: string;
  reporterNickname: string;
  status: ReportStatus;
  /** 조치된 신고의 조치 일시·내용 */
  action?: { at: string; label: string } | undefined;
};

export type HistoryItem = { at: string; type: string; detail: string };

export type Suspension = {
  startAt: string;
  /** 영구면 null */
  endAt: string | null;
  days: number | null;
  reason: ReportReason;
};

export type MemberDetail = {
  id: string;
  nickname: string;
  profileImageUrl?: string | undefined;
  memberStatus: MemberStatus;
  provider: SignupProvider;
  /** 지금 정지 중일 때의 정지 정보 */
  suspension: Suspension | null;
  /** 정지 이력 여부(「이용 정지 이력 없음」 표시용) */
  hasSuspensionHistory: boolean;
  bunches: { name: string; role: BunchRole }[];
  /** 최신순 신고 목록 */
  reports: ReportItem[];
  /** 같은 번치가 같은 대상을 다시 신고한 건수(9.2.5 로직 3) */
  duplicateCount: number;
  /** 최신순 처리 이력 */
  history: HistoryItem[];
};

export type MembersParams = {
  tab: ReportStatus;
  reason: ReportReason | 'all';
  q: string;
  sort: 'latest' | 'oldest';
  page: number;
  /** 한 페이지 행 수(창 높이에 맞춰 계산) */
  size: number;
};

export type MembersResult = {
  items: MemberRow[];
  total: number;
  pageCount: number;
  /** 지금 신고 사유·검색어 조건에서의 탭별 건수 */
  tabCounts: Record<ReportStatus, number>;
};

export type SuspendInput = { period: SuspensionPeriod; reason: ReportReason; memo: string };

/** 창이 낮아도 한 페이지에 보여 줄 최소 행 수(그보다 낮으면 화면 스크롤) */
export const MIN_ROWS_PER_PAGE = 5;
/** 내부 메모 최대 글자 수(9.2.8 로직 3) */
export const MEMO_MAX_LENGTH = 200;
