import { ApiError } from '@app/api-core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PhotoTooLargeError } from '@/lib/photo';
import type { SpotInput } from './types';
import { getSpotDetail, getSpots, registerSpot, saveSpotDraft, stopSpot, updateSpot } from './api';

// HTTP 경계(fetch)만 흉내 냄. 실제 요청 도구가 envelope 해제·스키마 검사·오류 변환을 거침
// respond(경로)는 성공 data를 돌려주거나, ApiError를 던지면 그 상태·코드의 실패 envelope로 응답
type Call = { path: string; method: string; searchParams: Record<string, string>; form?: FormData };
const API_PREFIX = '/api/';
const calls: Call[] = [];
const respond = vi.hoisted(() => vi.fn<(path: string) => unknown>());
vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
  const request = input instanceof Request ? input : new Request(input, init);
  const url = new URL(request.url);
  const path = url.pathname.slice(API_PREFIX.length);
  const isForm = request.headers.get('content-type')?.startsWith('multipart/form-data');
  calls.push({
    path,
    method: request.method.toLowerCase(),
    searchParams: Object.fromEntries(url.searchParams),
    ...(isForm ? { form: await request.formData() } : {}),
  });
  try {
    return Response.json({ success: true, data: await respond(path), error: null });
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    return Response.json(
      {
        success: false,
        data: null,
        error: { code: error.code, message: error.message, detail: null },
      },
      { status: error.status ?? 500 },
    );
  }
});

afterEach(() => {
  calls.length = 0;
  respond.mockReset();
});

const listItem = {
  id: 12,
  status: 'LIVE',
  name: '플로디스튜디오',
  introduction: '도자기 원데이 클래스',
  photoUrl: 'https://photo/12.jpg',
  locationGuide: '서울숲역 도보 7분',
  startDate: '2026-12-03',
  endDate: '2026-12-16',
  createdAt: '2026-12-02T12:00:00Z',
};

const detail = {
  ...listItem,
  tags: ['예약 가능'],
  externalLink: 'https://example.com/reserve',
  place: {
    provider: 'kakao',
    externalId: '12345678',
    name: '플로디',
    address: '서울 성동구 서울숲길 1',
  },
  updatedAt: '2026-12-04T03:00:00Z',
  changes: [{ changedAt: '2026-12-04T03:00:00Z', type: 'EDIT', content: "한 줄 소개 'A' → 'B'" }],
};

describe('목록', () => {
  it('조건을 서버 query로 바꾸고(검색어 50자·100행 한도) 행·탭 건수를 화면 모양으로', async () => {
    respond.mockReturnValue({
      items: [listItem, { id: 11, status: 'DRAFT', createdAt: '2026-12-01T09:00:00Z' }],
      totalCount: 2,
      tabCounts: { all: 2, live: 1, scheduled: 0, draft: 1, ended: 0 },
      page: 1,
      size: 100,
    });
    const result = await getSpots({
      tab: 'active',
      field: 'location',
      q: ` ${'가'.repeat(60)} `,
      sort: 'oldest',
      page: 1,
      size: 120,
    });
    expect(calls[0]?.searchParams).toEqual({
      status: 'LIVE',
      searchField: 'LOCATION_GUIDE',
      sort: 'OLDEST',
      page: '1',
      size: '100',
      query: '가'.repeat(50),
    });
    expect(result.tabCounts).toEqual({ all: 2, active: 1, scheduled: 0, draft: 1, ended: 0 });
    expect(result.items[0]).toMatchObject({
      id: '12',
      status: 'active',
      startDate: '2026-12-03',
      endDate: '2026-12-16',
      // 콕·숨김 번치 수는 Swagger에 아직 없음. 노출 중인데 빠지면 0(첫 집계 전과 같음)
      pickCount: 0,
      hiddenCount: 0,
    });
    expect(result.items[1]).toMatchObject({
      id: '11',
      status: 'draft',
      name: '',
      startDate: null,
      pickCount: null,
    });
  });
});

describe('상세', () => {
  it('장소·변경 이력·성과를 화면 모양으로, 노출 중인데 성과가 빠지면 0', async () => {
    respond.mockReturnValue(detail);
    await expect(getSpotDetail('12')).resolves.toMatchObject({
      place: { provider: 'kakao', id: '12345678', name: '플로디' },
      linkUrl: 'https://example.com/reserve',
      metrics: { impressions: 0, picks: 0, clicks: 0, hides: 0, pickRate: 0, period: null },
      history: [{ at: '2026-12-04T03:00:00Z', type: '수정', detail: "한 줄 소개 'A' → 'B'" }],
    });
  });

  it('첫 집계 전(날짜 일부·비율 null)이면 기간 없음, 하루평균·비율 0', async () => {
    respond.mockReturnValueOnce({
      ...detail,
      performance: {
        startDate: '2026-12-03',
        elapsedDays: null,
        impressions: 0,
        kokBunches: 0,
        kokRate: null,
        clicks: 0,
        hiddenBunches: 0,
        aggregatedAt: null,
      },
    });
    await expect(getSpotDetail('12')).resolves.toMatchObject({
      metrics: { dailyAverage: 0, pickRate: 0, clickRate: 0, hideRate: 0, period: null },
    });
  });

  it('노출 기간이 날짜만(「YYYY-MM-DD」)이 아니면 응답 계약 오류로 막는다', async () => {
    respond.mockReturnValue({ ...detail, startDate: '2026-12-03T00:00:00' });
    await expect(getSpotDetail('12')).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
  });

  it('성과가 오면 서버 값(하루평균·비율·기간 포함), 노출 예정은 성과 없음(null)', async () => {
    respond.mockReturnValueOnce({
      ...detail,
      performance: {
        startDate: '2026-12-03',
        lastDate: '2026-12-11',
        elapsedDays: 9,
        impressions: 3000,
        dailyAverageImpressions: 333,
        kokBunches: 45,
        kokRate: 1.5,
        clicks: 210,
        clickRate: 7.0,
        hiddenBunches: 2,
        hiddenRate: 0.07,
        aggregatedAt: '2026-12-11T03:00:00Z',
      },
    });
    await expect(getSpotDetail('12')).resolves.toMatchObject({
      metrics: {
        impressions: 3000,
        picks: 45,
        clicks: 210,
        hides: 2,
        dailyAverage: 333,
        pickRate: 1.5,
        clickRate: 7.0,
        hideRate: 0.07,
        period: { start: '2026-12-03', last: '2026-12-11', days: 9 },
      },
      pickCount: 45,
      hiddenCount: 2,
    });
    respond.mockReturnValueOnce({ ...detail, status: 'SCHEDULED' });
    await expect(getSpotDetail('12')).resolves.toMatchObject({ metrics: null, pickCount: null });
  });
});

const input: SpotInput = {
  photoFile: new File(['x'], 'photo.png', { type: 'image/png' }),
  hasPhoto: true,
  name: '플로디스튜디오',
  intro: '',
  tags: ['예약 가능'],
  place: { provider: 'kakao', id: '12345678', name: '플로디', address: '서울' },
  locationGuide: '서울숲역',
  linkUrl: null,
  startDate: '2026-12-03',
  endDate: null,
};

const spotPart = async (form: FormData | undefined) => {
  const part = form?.get('spot');
  if (!(part instanceof Blob)) throw new Error('spot 파트 없음');
  return JSON.parse(await part.text()) as Record<string, unknown>;
};

describe('저장', () => {
  it('새 임시 저장은 POST multipart(spot JSON + photo), 빈 값은 null', async () => {
    respond.mockReturnValue({ ...detail, id: 20, status: 'DRAFT' });
    const saved = await saveSpotDraft(input, null);
    expect(saved).toBe('20');
    expect(calls[0]).toMatchObject({ path: 'v1/admin/spots', method: 'post' });
    expect(await spotPart(calls[0]?.form)).toEqual({
      mode: 'DRAFT',
      name: '플로디스튜디오',
      introduction: null,
      tags: ['예약 가능'],
      place: { provider: 'kakao', externalId: '12345678', name: '플로디', address: '서울' },
      locationGuide: '서울숲역',
      externalLink: null,
      startDate: '2026-12-03',
      endDate: null,
      removePhoto: false,
    });
    expect(calls[0]?.form?.get('photo')).toBeInstanceOf(File);
  });

  it('이어 쓴 임시 저장 등록은 PUT REGISTER, 사진을 지웠으면 removePhoto·사진 파트 없음', async () => {
    // 저장 응답은 ID만 봄(명세처럼 changes가 없어도 성공)
    respond.mockReturnValue({ id: 20 });
    await expect(registerSpot({ ...input, photoFile: null, hasPhoto: false }, '20')).resolves.toBe(
      '20',
    );
    expect(calls[0]).toMatchObject({ path: 'v1/admin/spots/20', method: 'put' });
    expect(await spotPart(calls[0]?.form)).toMatchObject({ mode: 'REGISTER', removePhoto: true });
    expect(calls[0]?.form?.get('photo')).toBeNull();
  });

  it('수정은 PUT REGISTER, 사진을 바꾸지 않으면 사진 파트 없이 기존 사진 유지', async () => {
    respond.mockReturnValue(detail);
    await updateSpot('12', { ...input, photoFile: null });
    expect(calls[0]).toMatchObject({ path: 'v1/admin/spots/12', method: 'put' });
    expect(await spotPart(calls[0]?.form)).toMatchObject({ mode: 'REGISTER', removePhoto: false });
    expect(calls[0]?.form?.get('photo')).toBeNull();
  });

  it('줄이지 못해 4MB를 넘는 사진은 요청을 보내지 않고 실패한다', async () => {
    // 테스트 환경에는 이미지 디코더가 없어 줄이지 못하고 원본 그대로
    const big = new File([new Uint8Array(4 * 1024 * 1024 + 1)], 'big.jpg', { type: 'image/jpeg' });
    await expect(saveSpotDraft({ ...input, photoFile: big }, null)).rejects.toBeInstanceOf(
      PhotoTooLargeError,
    );
    expect(calls).toHaveLength(0);
  });
});

describe('노출 중지', () => {
  it('해당 경로로 POST, 이미 종료면 409 ADMIN_003', async () => {
    respond.mockReturnValueOnce(null);
    await stopSpot('12');
    expect(calls[0]).toMatchObject({ path: 'v1/admin/spots/12/stop', method: 'post' });

    respond.mockImplementationOnce(() => {
      throw new ApiError({ message: '종료됨', category: 'server', status: 409, code: 'ADMIN_003' });
    });
    await expect(stopSpot('12')).rejects.toMatchObject({ status: 409, code: 'ADMIN_003' });
  });
});
