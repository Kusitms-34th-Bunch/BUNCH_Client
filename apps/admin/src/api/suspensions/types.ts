// 정지 대상(회원·번치) 화면 타입. 서버 응답 모양은 schemas.ts의 zod 스키마가 정하고(생성 타입과 satisfies), mappers.ts가 이 타입으로 바꿈
import type {
  BunchRole,
  HistoryItem,
  PastSuspension,
  ReportCounts,
  ReportItem,
  Suspension,
  SuspensionSort,
  SuspensionStatus,
} from '../types';

export type MemberStatus = 'active' | 'suspended' | 'withdrawn';
export type SignupProvider = 'kakao' | 'google' | 'apple';

/** 목록 한 줄(정지 이력이 있는 회원 한 명당 한 줄, 화면설계서 6-1) */
export type MemberRow = {
  id: string;
  /** 해제 뒤 탈퇴한 회원이면 null(화면은 「탈퇴한 회원」 + 회원 ID) */
  nickname: string | null;
  /** 대표 소속 번치 이름(없으면 null)과 나머지 번치 수(「{이름} 외 N」) */
  bunchName: string | null;
  otherBunchCount: number;
  memberStatus: MemberStatus;
  /** 정지 중이면 지금 정지, 해제됐으면 마지막 정지 */
  suspension: Suspension;
  /** 해제됐으면 해제 일시(ISO), 정지 중이면 null */
  releasedAt: string | null;
};

/** 회원·번치 상세가 함께 쓰는 받은 신고 요약(최근 신고 한 건 + 건수) */
type ReceivedReportSummary = {
  /** 최근 신고(없으면 null) */
  latestReport: ReportItem | null;
  reportCounts: ReportCounts;
  /** 최신순 처리 이력 */
  history: HistoryItem[];
};

export type MemberDetail = ReceivedReportSummary & {
  id: string;
  /** 해제 뒤 탈퇴한 회원이면 null */
  nickname: string | null;
  profileImageUrl?: string | undefined;
  memberStatus: MemberStatus;
  /** 가입 방식. 서버가 주지 않거나 모르는 값이면 null(「가입」 문구를 숨김) */
  provider: SignupProvider | null;
  /** 지금 정지 중일 때의 정지 정보 */
  suspension: Suspension | null;
  /** 해제된 마지막 정지(정지 중이면 null) */
  lastSuspension: PastSuspension | null;
  /** 지금까지 정지된 횟수 */
  suspensionCount: number;
  bunches: { name: string; role: BunchRole }[];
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

export type BunchStatus = 'active' | 'suspended';

/** 목록 한 줄(정지 이력이 있는 번치 한 곳당 한 줄, 화면설계서 6-4) */
export type BunchRow = {
  id: string;
  /** 그사이 삭제된 번치는 이름·관리자가 없음(화면은 「삭제된 번치」 + 번치 ID) */
  name: string | null;
  adminNickname: string | null;
  deleted: boolean;
  bunchStatus: BunchStatus;
  /** 정지 중이면 지금 정지, 해제됐으면 마지막 정지 */
  suspension: Suspension;
  /** 해제됐으면 해제 일시(ISO), 정지 중이면 null */
  releasedAt: string | null;
};

export type BunchDetail = ReceivedReportSummary & {
  id: string;
  name: string | null;
  profileImageUrl?: string | undefined;
  /** 개설 일시(ISO). 삭제된 번치는 null */
  createdAt: string | null;
  deleted: boolean;
  bunchStatus: BunchStatus;
  suspension: Suspension | null;
  lastSuspension: PastSuspension | null;
  suspensionCount: number;
  /** 정지 사유에 함께 보이는 번들 누적 신고 횟수. 이 기능 이전 정지는 null(숨김) */
  accumulatedCount: number | null;
  adminNickname: string | null;
  memberCount: number;
};

export type BunchesParams = {
  status: SuspensionStatus;
  q: string;
  sort: SuspensionSort;
  page: number;
  size: number;
};

export type BunchesResult = { items: BunchRow[]; total: number; pageCount: number };

export type SuspensionCounts = { members: number; bunches: number };
