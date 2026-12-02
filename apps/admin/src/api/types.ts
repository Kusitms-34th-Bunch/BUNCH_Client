// 여러 리소스(회원·번치·신고)가 함께 쓰는 서버 계약 값. 값 이름은 API가 나오면 서버 코드에 맞춤
export const REPORT_STATUSES = ['received', 'reviewing', 'actioned', 'dismissed'] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const REPORT_REASONS = ['spam', 'inappropriate', 'harassment', 'privacy', 'etc'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export type ReportTarget = 'bundle' | 'comment' | 'reply' | 'bunch';
export type BunchRole = 'owner' | 'admin' | 'member';

/** 정지 기간: 7일·30일·영구 */
export type SuspensionPeriod = 7 | 30 | 'permanent';
/** 회원・번치 관리 목록의 상태 필터(기능명세 9.2.2): 전체(정지 이력 있음 모두) / 정지 중 / 해제됨 */
export type SuspensionStatus = 'all' | 'suspended' | 'released';
/** 목록 정렬(기능명세 9.2.3 로직 4): 해제 임박순은 정지 중에서만 */
export type SuspensionSort = 'latest' | 'releaseSoon';

export type Suspension = {
  startAt: string;
  /** 정지가 끝나는 일시, 영구면 null */
  endAt: string | null;
  days: number | null;
  reason: ReportReason;
};

/** 회원·번치가 받은 신고 한 건 */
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
  /** 처리 완료된 신고의 처리 일시·결과(숨김·삭제·정지 시 일괄 조치·작성자 삭제) */
  action?: { at: string; label: string } | undefined;
  /** 신고 조회 및 처리의 신고 ID(카드를 누르면 그 신고 상세로, 기능명세 9.2.5 상세 동작 5) */
  reportId: string;
};

/** 처리 이력 한 줄(서버가 문장으로 준다고 가정) */
export type HistoryItem = { at: string; type: string; detail: string };

/** 지난 정지(해제됨) */
export type PastSuspension = Suspension & {
  releasedAt: string;
  /** 기간 만료로 풀렸는지, 관리자가 풀었는지 */
  releaseMethod: 'expired' | 'admin';
};
