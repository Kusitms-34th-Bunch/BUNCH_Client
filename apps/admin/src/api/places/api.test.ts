import { afterEach, describe, expect, it, vi } from 'vitest';
import { searchPlaces } from './api';

// HTTP 경계(fetch)만 흉내 냄. 실제 요청 도구가 envelope 해제·스키마 검사를 거침
const fetchMock = vi.fn<typeof fetch>();
vi.stubGlobal('fetch', fetchMock);

afterEach(() => {
  fetchMock.mockReset();
});

describe('searchPlaces', () => {
  it('BFF 장소 검색에 검색어(앞뒤 공백 제거, 50자)를 보내고 결과를 화면 모양으로', async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({
        success: true,
        data: {
          places: [
            {
              provider: 'kakao',
              externalId: '123',
              name: '플로디',
              category: null,
              address: '서울',
            },
          ],
        },
        error: null,
      }),
    );
    await expect(searchPlaces(`  ${'가'.repeat(60)}  `)).resolves.toEqual([
      { provider: 'kakao', id: '123', name: '플로디', category: undefined, address: '서울' },
    ]);
    const request = fetchMock.mock.calls[0]?.[0] as Request;
    const url = new URL(request.url);
    expect(url.pathname).toBe('/api/places/search');
    expect(url.searchParams.get('q')).toBe('가'.repeat(50));
  });
});
