// 여러 리소스(회원·번치·신고)가 함께 쓰는 서버 계약 값
export const REPORT_STATUSES = ['received', 'reviewing', 'actioned', 'dismissed'] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const REPORT_REASONS = ['spam', 'inappropriate', 'harassment', 'privacy', 'etc'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export type ReportTarget = 'bundle' | 'comment' | 'reply' | 'bunch';
export type BunchRole = 'owner' | 'admin' | 'member';

export type SuspensionPeriod = 7 | 30 | 'permanent';
/** 회원・번치 관리 목록의 상태 필터(기능명세 9.2.2): 전체(정지 이력 있음 모두) / 정지 중 / 해제됨 */
export type SuspensionStatus = 'all' | 'suspended' | 'released';
/** 목록 정렬(기능명세 9.2.3 로직 4): 해제 임박순은 정지 중에서만 */
export type SuspensionSort = 'latest' | 'releaseSoon';

export type Suspension = {
  startAt: string;
  /** 영구면 null */
  endAt: string | null;
  days: number | null;
  /** 정지 사유. 서버가 주지 않으면 null(화면은 「-」) */
  reason: ReportReason | null;
};

/** 회원·번치가 받은 신고 한 건 */
export type ReportItem = {
  id: string;
  reportedAt: string;
  target: ReportTarget;
  /** 신고 접수 때 저장한 콘텐츠 내용 */
  content: string;
  reason: ReportReason;
  /** 신고가 접수된(신고자가 속한) 번치 */
  reporterBunch: string;
  /** 탈퇴한 신고자면 null(화면은 「탈퇴한 회원」) */
  reporterNickname: string | null;
  status: ReportStatus;
  /** 처리 완료된 신고의 처리 일시·결과(숨김·삭제·정지 시 일괄 조치·작성자 삭제) */
  action?: { at: string; label: string } | undefined;
  /** 신고 조회 및 처리의 신고 ID(카드를 누르면 그 신고 상세로, 기능명세 9.2.5 상세 동작 5) */
  reportId: string;
};

/** 받은 신고 수(기능명세 9.2.4·9.2.8 「N건 | 조치 N건 기각 N건 중복 N건 자진 삭제 N회」) */
export type ReportCounts = {
  total: number;
  actioned: number;
  dismissed: number;
  /** 같은 번치가 같은 대상을 다시 신고한 건수 */
  duplicate: number;
  /** 신고받은 콘텐츠를 스스로 삭제한 횟수(참고용) */
  selfDeleted: number;
};

export type ReceivedReportsFilter = { status: ReportStatus | 'all'; reason: ReportReason | 'all' };

/** 받은 신고 내역 한 묶음(커서 방식, 기능명세 9.2.5·9.2.9) */
export type ReceivedReportsPage = {
  items: ReportItem[];
  /** 처리 상태별 건수(필터 Dropdown의 「접수(N)」 등) */
  statusCounts: Record<ReportStatus, number>;
  /** 다음 묶음 커서. 없으면 끝 */
  nextCursor: string | null;
  /** 번치 번들 신고 내역의 번치 요약(회원 신고 내역은 null) */
  bunch: ReceivedBunch | null;
};

/** 번치 번들 신고 내역 위 요약에 쓰는 번치 정보(정지 이력이 없어 상세가 없는 번치도) */
export type ReceivedBunch = {
  id: string;
  name: string | null;
  deleted: boolean;
  bunchStatus: 'active' | 'suspended';
  adminNickname: string | null;
  memberCount: number;
};

/** 처리 이력 한 줄(화면 문장) */
export type HistoryItem = { at: string; type: string; detail: string };

/** 지난 정지(해제됨) */
export type PastSuspension = Suspension & {
  releasedAt: string;
  /** 기간 만료로 풀렸는지, 관리자가 풀었는지 */
  releaseMethod: 'expired' | 'admin';
};
