// 번치 스팟 화면 타입. 서버 응답은 schemas.ts가 검증하고 mappers.ts가 이 타입으로 변환

/** 노출 상태(기능명세 9.4.2): 노출 중·노출 예정·임시 저장·종료 */
export const SPOT_STATUSES = ['active', 'scheduled', 'draft', 'ended'] as const;
export type SpotStatus = (typeof SPOT_STATUSES)[number];
export type SpotTab = 'all' | SpotStatus;
/** 조회 조건(기능명세 9.4.3 로직 1): 전체(장소명·위치 안내 중 하나라도) / 장소명 / 위치 안내 */
export type SpotSearchField = 'all' | 'name' | 'location';

/** 목록 한 줄(기능명세 9.4.4). 임시 저장처럼 값이 없는 칸은 null */
export type SpotRow = {
  id: string;
  name: string;
  intro: string;
  locationGuide: string;
  /** 대표 사진 썸네일 주소(없으면 회색 자리) */
  thumbnailUrl: string | null;
  status: SpotStatus;
  /** 노출 시작일·종료일(「YYYY-MM-DD」, 한국 시간 날짜, 시작일 00:00~종료일 23:59 노출). 임시 저장이면 정하지 않았을 수 있음 */
  startDate: string | null;
  endDate: string | null;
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
  /** 탭 옆 건수(서버 tabCounts: 검색어와 관계없는 상태별 전체 건수) */
  tabCounts: Record<SpotTab, number>;
};

/** 성과 지표(기능명세 9.4.13 상세 동작 3). 노출 예정·임시 저장이면 받지 않음. 서버는 1시간마다 집계 */
export type SpotMetrics = {
  impressions: number;
  /** 콕한 번치 수 */
  picks: number;
  /** 사진 클릭(링크 이동) 수 */
  clicks: number;
  /** 숨긴 번치 수 */
  hides: number;
  /** 하루평균 노출(서버 값, 첫 집계 전이면 0) */
  dailyAverage: number;
  /** 콕 비율: 노출 대비 퍼센트(서버 값, 1.5 = 1.5%, 노출이 없거나 첫 집계 전이면 0) */
  pickRate: number;
  /** 사진 클릭률: 노출 대비 퍼센트(pickRate와 같은 단위) */
  clickRate: number;
  /** 숨김 비율: 노출 대비 퍼센트(pickRate와 같은 단위) */
  hideRate: number;
  /** 집계 기간(첫날·마지막 날 「YYYY-MM-DD」)과 경과일. 첫 집계 전이면 null */
  period: { start: string; last: string; days: number } | null;
};

/** 변경 이력 한 줄(기능명세 9.4.13 상세 동작 5) */
type SpotHistoryItem = {
  at: string;
  /** 변경 유형(예: 수정) */
  type: string;
  detail: string;
};

/** 장소 검색으로 고른 장소(기능명세 9.4.8). 같은 장소인지는 제공자 + 외부 ID로 판단(로직 2) */
export type SpotPlace = {
  /** 장소 제공자(지금은 kakao) */
  provider: string;
  /** 장소 검색 서비스의 외부 ID */
  id: string;
  name: string;
  address: string;
};

export type SpotDetail = SpotRow & {
  tags: string[];
  /** 고른 장소(상세 등록 정보의 주소). 임시 저장이면 고르지 않았을 수 있음 */
  place: SpotPlace | null;
  linkUrl: string | null;
  metrics: SpotMetrics | null;
  history: SpotHistoryItem[];
};

/**
 * 등록·임시 저장·수정 요청 값(기능명세 9.4.6~9.4.9). 사진은 저장 요청(multipart)에 같이 보냄
 * 수정은 폼 전체를 보냄(보내지 않은 값은 서버가 비움)
 */
export type SpotInput = {
  /** 새로 고른 사진(바꾸지 않았으면 null, 기존 사진 유지) */
  photoFile: File | null;
  /** 사진이 있는지(기존 사진 유지 포함). 저장해 둔 사진을 지웠으면 false */
  hasPhoto: boolean;
  name: string;
  intro: string;
  tags: string[];
  place: SpotPlace | null;
  locationGuide: string;
  linkUrl: string | null;
  /** 노출 시작일·종료일(YYYY-MM-DD, 한국 시간 날짜). 서버가 시작일 00:00~종료일 23:59로 노출 */
  startDate: string | null;
  endDate: string | null;
};
