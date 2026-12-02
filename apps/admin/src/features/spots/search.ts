import type { SpotSearchField, SpotsParams, SpotTab } from '@/api/spots/types';
import { pickSearchPage } from '@/lib/searchParams';
import { SPOT_FIELDS, SPOT_TABS } from './model';

/** URL에 남기는 목록 조건(spots.spec.md 「사용자 흐름과 route」). 기본값은 URL에서 빠짐 */
export type SpotsSearch = {
  tab?: Exclude<SpotTab, 'all'> | undefined;
  field?: Exclude<SpotSearchField, 'all'> | undefined;
  q?: string | undefined;
  sort?: 'oldest' | undefined;
  page?: number | undefined;
};

const pick = <T extends string>(values: readonly T[], value: unknown): T | undefined =>
  values.find((item) => item === value);

/** route 경계에서 검사, 잘못된 값은 기본값(빠짐)으로 처리 */
export const validateSpotsSearch = (search: Record<string, unknown>): SpotsSearch => {
  const tab = pick(SPOT_TABS, search.tab);
  const field = pick(SPOT_FIELDS, search.field);
  // 라우터는 주소의 값을 JSON으로 읽어 숫자만 있는 검색어(?q=123)가 숫자로 들어옴
  const q =
    typeof search.q === 'string' || typeof search.q === 'number' ? String(search.q).trim() : '';
  return {
    tab: tab === 'all' ? undefined : tab,
    field,
    q: q === '' ? undefined : q,
    sort: search.sort === 'oldest' ? 'oldest' : undefined,
    page: pickSearchPage(search.page),
  };
};

/** URL 조건과 한 페이지 행 수를 요청 값으로(빠진 값은 기본값) */
export const toSpotsParams = (search: SpotsSearch, size: number): SpotsParams => ({
  tab: search.tab ?? 'all',
  field: search.field ?? 'all',
  q: search.q ?? '',
  sort: search.sort ?? 'latest',
  page: search.page ?? 1,
  size,
});

// 스팟 ID(예: 0012) 형식
const SPOT_ID = /^\d{1,10}$/;

/** 등록 화면 주소 조건: 이어서 쓸 임시 저장 ID(spots.spec.md 「사용자 흐름과 route」) */
export type SpotFormSearch = { draft?: string | undefined };

export const validateSpotFormSearch = (search: Record<string, unknown>): SpotFormSearch => {
  // 라우터가 숫자만 있는 값(?draft=0008)을 숫자로 읽을 수 있어 문자열·숫자만 받음
  const draft =
    typeof search.draft === 'string' || typeof search.draft === 'number'
      ? String(search.draft)
      : '';
  return { draft: SPOT_ID.test(draft) ? draft : undefined };
};
