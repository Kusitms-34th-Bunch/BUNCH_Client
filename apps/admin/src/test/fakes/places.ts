// 테스트 전용 장소 검색 가짜 서버. 테스트에서 `vi.mock('@/api/places/api', () => import('@/test/fakes/places'))`로 끼움

import type * as RealApi from '@/api/places/api';
import type { Place } from '@/api/places/types';
import { wait } from '@/test/fake';

const PLACES: Place[] = [
  {
    provider: 'kakao',
    id: 'place-flody-yeonnam',
    name: '플로디스튜디오 연남점',
    category: '공방',
    address: '서울 마포구 연남로 12, 2층',
  },
  {
    provider: 'kakao',
    id: 'place-flody-seongsu',
    name: '플로디스튜디오 성수점',
    category: '공방',
    address: '서울 성동구 서울숲2길 32-14 2층',
  },
  {
    provider: 'kakao',
    id: 'place-flody-ceramic',
    name: '플로디 세라믹',
    category: '도자기 공방',
    address: '경기 성남시 분당구 정자일로 95',
  },
  {
    provider: 'kakao',
    id: 'place-hangang-picnic',
    name: '한강 노을 피크닉존',
    category: '공원',
    address: '서울 영등포구 여의동로 330',
  },
  {
    provider: 'kakao',
    id: 'place-corner-books',
    name: '모퉁이 서가',
    category: '북카페',
    address: '서울 마포구 망원로 77 2층',
  },
];

/** 장소명으로 검색(공백 무시, 부분 일치) */
export async function searchPlaces(query: string, signal?: AbortSignal): Promise<Place[]> {
  await wait(signal);
  const keyword = query.replace(/\s/g, '');
  return PLACES.filter((place) => place.name.replace(/\s/g, '').includes(keyword));
}

// 실제 api.ts와 같은 함수 모양인지 컴파일 때 확인(vi.mock 팩토리는 타입 검사를 받지 않음)
const apiShape = { searchPlaces } satisfies typeof RealApi;
void apiShape;
