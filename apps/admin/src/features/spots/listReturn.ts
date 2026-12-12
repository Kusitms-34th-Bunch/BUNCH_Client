import { getRouteApi, useLocation } from '@tanstack/react-router';
import { useMemo } from 'react';
import { type SpotsSearch, validateSpotsSearch } from './search';

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** 등록·수정 화면을 연 목록 조건(끝나면 그 탭·페이지로 돌아감, spots.spec.md 「사용자 흐름과 route」) */
    spotsListSearch?: SpotsSearch;
  }
}

const listRoute = getRouteApi('/_admin/spots');

/** 목록에서 등록·수정 화면으로 갈 때 지금 목록 조건을 이동 기록에 남김(주소에는 쓰지 않음) */
export const useSpotsListState = () => {
  const search = listRoute.useSearch();
  return { spotsListSearch: search };
};

/**
 * 등록·수정 화면에서 돌아갈 목록 조건. 새로고침해도 이동 기록에 남아 있음
 * 이동 기록 값은 브라우저가 들고 있던 값이라 route 경계와 같은 검사를 거침, 목록을 거치지 않고 열었으면 기본 목록
 */
export const useSpotsListReturn = (): SpotsSearch => {
  const saved: unknown = useLocation({ select: (location) => location.state.spotsListSearch });
  // 같은 기록이면 다시 만들지 않음
  return useMemo(
    () =>
      typeof saved === 'object' && saved !== null
        ? validateSpotsSearch(saved as Record<string, unknown>)
        : {},
    [saved],
  );
};
