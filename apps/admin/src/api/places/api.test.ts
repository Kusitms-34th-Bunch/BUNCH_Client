import { afterEach, describe, expect, it, vi } from 'vitest';
import { searchPlaces } from './api';

const searchMock = vi.hoisted(() => vi.fn<(_keyword: string) => Promise<unknown>>());
vi.mock('./kakaoSdk', () => ({ searchKakaoPlaces: searchMock }));

afterEach(() => {
  searchMock.mockReset();
});

const document = {
  id: '123',
  place_name: '플로디',
  category_name: '문화,예술 > 공방',
  address_name: '서울 마포구 연남동 1',
  road_address_name: '서울 마포구 연남로 12',
};

describe('searchPlaces', () => {
  it('검색어(앞뒤 공백 제거, 50자)를 보내고 결과를 화면 모양으로', async () => {
    searchMock.mockResolvedValueOnce([document]);
    await expect(searchPlaces(`  ${'가'.repeat(60)}  `)).resolves.toEqual([
      {
        provider: 'kakao',
        id: '123',
        name: '플로디',
        category: '공방',
        address: '서울 마포구 연남로 12',
      },
    ]);
    expect(searchMock.mock.calls[0]?.[0]).toBe('가'.repeat(50));
  });

  it('도로명 주소가 없으면 지번 주소를 쓰고, 저장할 수 없는 결과는 뺀다', async () => {
    searchMock.mockResolvedValueOnce([
      { ...document, road_address_name: '', category_name: '' },
      { ...document, id: undefined },
      { ...document, address_name: '', road_address_name: '' },
    ]);
    await expect(searchPlaces('플로디')).resolves.toEqual([
      {
        provider: 'kakao',
        id: '123',
        name: '플로디',
        category: undefined,
        address: '서울 마포구 연남동 1',
      },
    ]);
  });

  it('목록이 아닌 응답은 계약 위반으로 던진다', async () => {
    searchMock.mockResolvedValueOnce({});
    await expect(searchPlaces('플로디')).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
  });
});
