/** 장소 검색(검색어별 결과) */
export const placesKeys = {
  all: ['places'] as const,
  search: (query: string) => [...placesKeys.all, 'search', query] as const,
};
