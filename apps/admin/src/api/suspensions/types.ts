// 정지 대상(회원·번치) 서버 계약(요청·응답 타입)
import type {
  ReportReason,
  BunchRole,
  SuspensionPeriod,
  SuspensionStatus,
  SuspensionSort,
  Suspension,
  ReportItem,
  HistoryItem,
  PastSuspension,
} from '../types';

export type MemberStatus = 'active' | 'suspended' | 'withdrawn';
export type SignupProvider = 'kakao' | 'google' | 'apple';

/** 목록 한 줄(정지 이력이 있는 회원 한 명당 한 줄, 화면설계서 6-1) */
export type MemberRow = {
  id: string;
  /** 해제 뒤 탈퇴한 회원이면 null(화면은 「탈퇴한 회원」 + 회원 ID) */
  nickname: string | null;
  /** 소속 번치 이름 */
  bunchNames: string[];
  memberStatus: MemberStatus;
  /** 정지 중이면 지금 정지, 해제됐으면 마지막 정지 */
  suspension: Suspension;
  /** 해제됐으면 해제 일시(ISO), 정지 중이면 null */
  releasedAt: string | null;
};

export type MemberDetail = {
  id: string;
  /** 해제 뒤 탈퇴한 회원이면 null */
  nickname: string | null;
  profileImageUrl?: string | undefined;
  memberStatus: MemberStatus;
  provider: SignupProvider;
  /** 지금 정지 중일 때의 정지 정보 */
  suspension: Suspension | null;
  /** 해제된 마지막 정지(정지 중이면 null) */
  lastSuspension: PastSuspension | null;
  /** 지금까지 정지된 횟수 */
  suspensionCount: number;
  bunches: { name: string; role: BunchRole }[];
  /** 최신순 신고 목록 */
  reports: ReportItem[];
  /** 같은 번치가 같은 대상을 다시 신고한 건수 */
  duplicateCount: number;
  /** 신고받은 글을 스스로 삭제한 횟수(참고용) */
  selfDeletedCount: number;
  /** 최신순 처리 이력 */
  history: HistoryItem[];
};

export type MembersParams = {
  status: SuspensionStatus;
  q: string;
  sort: SuspensionSort;
  page: number;
  /** 한 페이지 행 수(창 높이에 맞춰 계산) */
  size: number;
};

export type MembersResult = {
  items: MemberRow[];
  total: number;
  pageCount: number;
};

export type SuspendInput = { period: SuspensionPeriod; reason: ReportReason; memo: string };

export type BunchStatus = 'active' | 'suspended';

/** 목록 한 줄(정지 이력이 있는 번치 한 곳당 한 줄, 화면설계서 6-4) */
export type BunchRow = {
  id: string;
  name: string;
  adminNickname: string;
  bunchStatus: BunchStatus;
  /** 정지 중이면 지금 정지, 해제됐으면 마지막 정지 */
  suspension: Suspension;
  /** 해제됐으면 해제 일시(ISO), 정지 중이면 null */
  releasedAt: string | null;
};

export type BunchDetail = {
  id: string;
  name: string;
  profileImageUrl?: string | undefined;
  /** 개설 일시(ISO) */
  createdAt: string;
  bunchStatus: BunchStatus;
  suspension: Suspension | null;
  lastSuspension: PastSuspension | null;
  suspensionCount: number;
  /** 정지 사유에 함께 보이는 번들 누적 신고 횟수 */
  accumulatedCount: number;
  adminNickname: string;
  memberCount: number;
  /** 이 번치의 번들에 접수된 신고(최신순) */
  reports: ReportItem[];
  duplicateCount: number;
  selfDeletedCount: number;
  history: HistoryItem[];
};

export type BunchesParams = {
  status: SuspensionStatus;
  q: string;
  sort: SuspensionSort;
  page: number;
  size: number;
};

export type BunchesResult = { items: BunchRow[]; total: number; pageCount: number };

export type SuspendBunchInput = { period: SuspensionPeriod; reason: ReportReason; memo: string };

export type SuspensionCounts = { members: number; bunches: number };
