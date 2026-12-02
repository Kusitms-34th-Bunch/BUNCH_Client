import type { Place } from './types';
// TODO(API 연결 전 임시, #682): 장소 검색 가짜 요청. API가 나오면 api.ts에 실제 요청을 쓰고 이 파일을 지움(spots.spec.md 「임시 동작」)
import { wait } from '../fake';

const PLACES: Place[] = [
  {
    id: 'place-flody-yeonnam',
    name: '플로디스튜디오 연남점',
    category: '공방',
    address: '서울 마포구 연남로 12, 2층',
  },
  {
    id: 'place-flody-seongsu',
    name: '플로디스튜디오 성수점',
    category: '공방',
    address: '서울 성동구 서울숲2길 32-14 2층',
  },
  {
    id: 'place-flody-ceramic',
    name: '플로디 세라믹',
    category: '도자기 공방',
    address: '경기 성남시 분당구 정자일로 95',
  },
  {
    id: 'place-hangang-picnic',
    name: '한강 노을 피크닉존',
    category: '공원',
    address: '서울 영등포구 여의동로 330',
  },
  {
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
