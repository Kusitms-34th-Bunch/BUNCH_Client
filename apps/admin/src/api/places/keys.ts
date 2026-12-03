export const placesKeys = {
  all: ['places'] as const,
  search: (query: string) => [...placesKeys.all, 'search', query] as const,
};
