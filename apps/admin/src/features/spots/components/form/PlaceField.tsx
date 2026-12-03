import { PlaceSearch, type PlaceSearchStatus } from '@app/design-system/admin';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import type { SpotPlace } from '@/api/spots/types';
import { placeSearchQueryOptions } from '@/api/places/queries';

// 기능명세 9.4.8 문구
const text = {
  label: '장소검색',
  placeholder: '장소명을 검색해 주세요.',
  empty: '검색 결과가 없어요. 다른 장소명으로 검색해주세요.',
  // 낭독용(화면에 보이지 않음)
  loading: '장소를 찾는 중',
} as const;

// 글자를 칠 때마다 요청하지 않게 입력이 멈춘 뒤 검색
const SEARCH_DELAY_MS = 300;

type PlaceFieldProps = {
  value: SpotPlace | null;
  onChange: (_place: SpotPlace) => void;
};

/** 장소 검색·선택·변경(기능명세 9.4.8 상세 동작 2). 「변경」 동작은 PlaceSearch가 맡음 */
export function PlaceField({ value, onChange }: PlaceFieldProps) {
  const [query, setQuery] = useState(value?.name ?? '');
  // 고른 장소 이름이 입력칸에 있을 때는(처음 열 때·고른 직후) 검색하지 않음
  const selectedName = value?.name ?? null;
  const [searched, setSearched] = useState(selectedName === null ? query.trim() : '');

  useEffect(() => {
    const next = query === selectedName ? '' : query.trim();
    const timer = setTimeout(() => setSearched(next), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [query, selectedName]);

  const { data, isFetching, isError } = useQuery(placeSearchQueryOptions(searched));
  const typing = query !== selectedName && query.trim() !== searched;

  // 검색어가 비면 idle(남겨 두면 「변경」 뒤 비운 채 벗어나도 고른 장소로 되돌리지 않음, PlaceSearch 계약)
  const status: PlaceSearchStatus =
    // 입력칸이 고른 장소 이름과 같으면 검색하지 않으므로 idle(「변경」 뒤 같은 이름을 다시 쳐도 받는 중에 멈추지 않게)
    query.trim() === '' || query === selectedName
      ? 'idle'
      : typing || isFetching || (!data && !isError)
        ? 'loading'
        : // 검색이 실패하면 결과 없음 문구 대신 비워 둠(안내는 공통 오류 토스트)
          isError
          ? 'idle'
          : data && data.length > 0
            ? 'results'
            : 'empty';

  return (
    <PlaceSearch
      label={text.label}
      required
      placeholder={text.placeholder}
      query={query}
      onQueryChange={setQuery}
      status={status}
      results={status === 'results' && data ? data : []}
      onSelect={(place) =>
        onChange({
          // PlaceSearch 결과 타입에는 제공자가 없어 받은 결과에서 찾음
          provider: data?.find((item) => item.id === place.id)?.provider ?? 'kakao',
          id: place.id,
          name: place.name,
          address: place.address,
        })
      }
      selected={value}
      emptyTitle={text.empty}
      loadingLabel={text.loading}
      formatResultsLabel={(count) => `검색 결과 ${count}건`}
      formatSelectedLabel={(name) => `${name} 선택됨`}
      className="w-full"
    />
  );
}
