// 번치 스팟 서버 계약(요청·응답 타입). 화면·가짜 요청·실제 요청이 함께 씀

/** 노출 상태(기능명세 9.4.2): 노출 중·노출 예정·임시 저장·종료 */
export const SPOT_STATUSES = ['active', 'scheduled', 'draft', 'ended'] as const;
export type SpotStatus = (typeof SPOT_STATUSES)[number];
/** 목록 탭: 전체 + 노출 상태 */
export type SpotTab = 'all' | SpotStatus;
/** 조회 조건(기능명세 9.4.3 로직 1): 전체(장소명·위치 안내 중 하나라도) / 장소명 / 위치 안내 */
export type SpotSearchField = 'all' | 'name' | 'location';

/** 목록 한 줄(기능명세 9.4.4). 임시 저장처럼 값이 없는 칸은 null */
export type SpotRow = {
  id: string;
  /** 장소명 */
  name: string;
  /** 한 줄 소개 */
  intro: string;
  /** 위치 안내 */
  locationGuide: string;
  /** 대표 사진 썸네일 주소(없으면 회색 자리) */
  thumbnailUrl: string | null;
  status: SpotStatus;
  /** 노출 시작(00:00)·종료(23:59) 시각. 임시 저장이면 정하지 않았을 수 있음 */
  startAt: string | null;
  endAt: string | null;
  /** 콕한 번치 수·숨긴 번치 수. 임시 저장이면 null */
  pickCount: number | null;
  hiddenCount: number | null;
  /** 등록일(정렬 기준, 기능명세 9.4.3 로직 2) */
  createdAt: string;
};

export type SpotsParams = {
  tab: SpotTab;
  field: SpotSearchField;
  q: string;
  sort: 'latest' | 'oldest';
  page: number;
  size: number;
};

export type SpotsResult = {
  items: SpotRow[];
  total: number;
  pageCount: number;
  /** 탭 옆 건수(검색 조건 적용) */
  tabCounts: Record<SpotTab, number>;
};

/** 성과 지표(기능명세 9.4.13 상세 동작 3). 노출 예정이면 받지 않음 */
export type SpotMetrics = {
  /** 노출 수 */
  impressions: number;
  /** 콕한 번치 수 */
  picks: number;
  /** 사진 클릭(링크 이동) 수 */
  clicks: number;
  /** 숨긴 번치 수 */
  hides: number;
};

/** 변경 이력 한 줄(기능명세 9.4.13 상세 동작 5) */
export type SpotHistoryItem = {
  at: string;
  /** 변경 유형(예: 수정) */
  type: string;
  /** 변경 내용 */
  detail: string;
};

export type SpotDetail = SpotRow & {
  tags: string[];
  /** 장소 주소 */
  address: string;
  /** 연결 링크(선택) */
  linkUrl: string | null;
  metrics: SpotMetrics | null;
  history: SpotHistoryItem[];
};
