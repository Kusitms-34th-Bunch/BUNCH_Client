import type { ColorBadgeColor } from '@app/design-system';
import type { SpotSearchField, SpotStatus, SpotTab } from '@/api/spots/types';

/** 탭 순서(기능명세 9.4.2 상세 동작 1) */
export const SPOT_TABS: readonly SpotTab[] = ['all', 'active', 'scheduled', 'draft', 'ended'];

/** 탭·상태 Badge 문구(탭과 같음, 기능명세 9.4.4 상세 동작 2) */
export const SPOT_TAB_LABEL: Record<SpotTab, string> = {
  all: '전체',
  active: '노출 중',
  scheduled: '노출 예정',
  draft: '임시 저장',
  ended: '종료',
};

/** 상태 Badge 색(Figma 8377:126011: 노출 중 brand, 노출 예정 주황, 임시 저장·종료 회색) */
export const SPOT_STATUS_COLOR: Record<SpotStatus, ColorBadgeColor> = {
  active: 'brand',
  scheduled: 'orange',
  draft: 'gray',
  ended: 'gray',
};

/** 조회 조건(기능명세 9.4.3 로직 1). 전체는 기본값이라 URL에 남지 않음 */
export const SPOT_FIELDS: readonly Exclude<SpotSearchField, 'all'>[] = ['name', 'location'];

/** 조회 조건 Dropdown 문구 */
export const SPOT_FIELD_ITEMS: { value: SpotSearchField; label: string }[] = [
  { value: 'all', label: '전체' },
  { value: 'name', label: '장소명' },
  { value: 'location', label: '위치 안내' },
];

/** 목록 0건 문구(기능명세 9.4.4 예외) */
export const EMPTY_TAB_TEXT: Record<SpotTab, { title: string; description?: string }> = {
  all: {
    title: '등록된 번치 스팟이 없어요.',
    description: '오른쪽 위 「번치 스팟 등록」으로 추가할 수 있어요.',
  },
  active: { title: '노출 중인 번치 스팟이 없어요.' },
  scheduled: { title: '노출 예정인 번치 스팟이 없어요.' },
  draft: { title: '임시 저장한 번치 스팟이 없어요.' },
  ended: { title: '종료된 번치 스팟이 없어요.' },
};

/** 검색어가 있는데 0건(주소로 바로 들어온 경우). 검색 결과 없음 문구(기능명세 9.4.3 예외)와 같음 */
export const EMPTY_SEARCH_TEXT = { title: '검색 결과가 없어요. 다시 확인해주세요.' } as const;

/** 창이 낮아도 한 페이지에 보여 줄 최소 행 수(다른 관리 목록과 같음) */
export const MIN_ROWS_PER_PAGE = 4;
