// 번치 스팟 API 서버 모양 응답 픽스처(schemas.ts 기준). 화면 테스트가 fetch 흉내 응답으로 씀
// 노출 날짜는 오늘(한국 시간) 기준이라 상태와 늘 맞음. 로직 없이 기본값에 덮어쓰기만 함

import type { z } from 'zod';
import type { spotDetailSchema, spotListItemSchema, spotListSchema } from '@/api/spots/schemas';
import { kstToday, toDateString } from '@/lib/calendarDate';

type ServerSpotDetail = z.input<typeof spotDetailSchema>;
type ServerSpotListItem = z.input<typeof spotListItemSchema>;
type ServerSpotList = z.input<typeof spotListSchema>;

/** 오늘(한국 시간)에서 며칠 뒤 날짜 「YYYY-MM-DD」(음수면 며칠 전) */
export const kstDay = (offset: number) => {
  const day = kstToday(new Date());
  day.setDate(day.getDate() + offset);
  return toDateString(day);
};

/** 상세(`AdminSpotResponse`). 기본값은 노출 중인 #S-0012 플로디스튜디오 */
export const flodySpot = (overrides: Partial<ServerSpotDetail> = {}): ServerSpotDetail => ({
  id: 12,
  status: 'LIVE',
  name: '플로디스튜디오',
  introduction: '도자기 원데이 클래스',
  tags: ['최대 4인', '1인 5-6만원', '예약 가능', '프라이빗 클래스'],
  locationGuide: '서울숲역 도보 7분, 뚝섬역 도보 9분',
  externalLink: 'https://flody.studio/oneday',
  place: {
    provider: 'kakao',
    externalId: 'place-flody',
    name: '플로디스튜디오',
    address: '서울 성동구 서울숲2길 32-14 2층',
  },
  startDate: kstDay(-8),
  endDate: kstDay(12),
  photoUrl: 'https://photo.test/spots/12.jpg',
  createdAt: '2026-11-24T01:00:00Z',
  updatedAt: '2026-11-27T05:05:00Z',
  changes: [
    {
      changedAt: '2026-11-27T05:05:00Z',
      type: 'EDIT',
      content: "홍보 문구 '뭉쳐봐요' → '여기서 뭉쳐봐요!'",
    },
  ],
  // 서버 집계 값(시작일 1일째, 오늘까지 9일째, 비율은 퍼센트)
  performance: {
    startDate: kstDay(-8),
    lastDate: kstDay(0),
    elapsedDays: 9,
    impressions: 12480,
    // 화면이 계산하지 않고 서버 값을 쓰는지 보이게 계산값(1,387·1.0%·2.7%)과 일부러 다르게
    dailyAverageImpressions: 1400,
    kokBunches: 128,
    kokRate: 1.5,
    clicks: 342,
    clickRate: 2.9,
    hiddenBunches: 4,
    hiddenRate: 0.032,
    aggregatedAt: '2026-11-27T05:00:00Z',
  },
  ...overrides,
});

/** 노출 예정인 #S-0009 모퉁이 서가 */
export const cornerBooksSpot = (overrides: Partial<ServerSpotDetail> = {}) =>
  flodySpot({
    id: 9,
    status: 'SCHEDULED',
    name: '모퉁이 서가',
    introduction: '북카페・프라이빗 독서룸',
    tags: ['조용한 공간'],
    locationGuide: '망원역 도보 5분',
    externalLink: null,
    place: {
      provider: 'kakao',
      externalId: 'place-corner',
      name: '모퉁이 서가',
      address: '서울 마포구 망원로 77 2층',
    },
    startDate: kstDay(5),
    endDate: kstDay(35),
    photoUrl: 'https://photo.test/spots/9.jpg',
    createdAt: '2026-11-18T01:00:00Z',
    changes: [],
    performance: null,
    ...overrides,
  });

/** 임시 저장인 #S-0008 성수 보드게임 라운지(사진·노출 기간 없음) */
export const boardGameDraftSpot = (overrides: Partial<ServerSpotDetail> = {}) =>
  flodySpot({
    id: 8,
    status: 'DRAFT',
    name: '성수 보드게임 라운지',
    introduction: '단체 보드게임 카페',
    tags: [],
    locationGuide: '성수역 도보 4분',
    externalLink: null,
    place: {
      provider: 'kakao',
      externalId: 'place-boardgame',
      name: '성수 보드게임 라운지',
      address: '서울 성동구 성수이로 88',
    },
    startDate: null,
    endDate: null,
    photoUrl: null,
    createdAt: '2026-11-17T01:00:00Z',
    changes: [],
    performance: null,
    ...overrides,
  });

/** 기간이 끝난 #S-0007 을지로 LP바 */
export const lpBarSpot = (overrides: Partial<ServerSpotDetail> = {}) =>
  flodySpot({
    id: 7,
    status: 'ENDED',
    name: '을지로 LP바',
    introduction: '6인 프라이빗 룸',
    tags: ['6인 룸', '예약제'],
    locationGuide: '을지로3가역 도보 2분',
    externalLink: 'https://example.com/lp',
    place: {
      provider: 'kakao',
      externalId: 'place-lp',
      name: '을지로 LP바',
      address: '서울 중구 을지로 120',
    },
    startDate: kstDay(-62),
    endDate: kstDay(-32),
    photoUrl: 'https://photo.test/spots/7.jpg',
    createdAt: '2026-10-01T01:00:00Z',
    changes: [],
    performance: {
      startDate: kstDay(-62),
      lastDate: kstDay(-32),
      elapsedDays: 31,
      impressions: 30210,
      dailyAverageImpressions: 975,
      kokBunches: 342,
      kokRate: 1.13,
      clicks: 905,
      clickRate: 3.0,
      hiddenBunches: 11,
      hiddenRate: 0.036,
      aggregatedAt: '2026-10-31T15:00:00Z',
    },
    ...overrides,
  });

/** 상세 픽스처의 목록 한 행(`AdminSpotListItem`) */
export const spotListItem = (spot: ServerSpotDetail): ServerSpotListItem => ({
  id: spot.id,
  status: spot.status,
  name: spot.name,
  introduction: spot.introduction,
  photoUrl: spot.photoUrl,
  locationGuide: spot.locationGuide,
  startDate: spot.startDate,
  endDate: spot.endDate,
  createdAt: spot.createdAt,
  kokBunches: spot.performance?.kokBunches ?? null,
  hiddenBunches: spot.performance?.hiddenBunches ?? null,
});

/** Figma 번치 스팟 목록(8377:126011)의 탭 건수 */
export const FIGMA_TAB_COUNTS: ServerSpotList['tabCounts'] = {
  all: 12,
  live: 3,
  scheduled: 1,
  draft: 2,
  ended: 6,
};

/** 목록 응답(`AdminSpotListResponse`). 전체 건수는 따로 안 주면 행 수 */
export const spotList = (
  spots: ServerSpotDetail[],
  {
    totalCount = spots.length,
    tabCounts = FIGMA_TAB_COUNTS,
  }: { totalCount?: number; tabCounts?: Partial<ServerSpotList['tabCounts']> } = {},
): ServerSpotList => ({
  items: spots.map(spotListItem),
  totalCount,
  tabCounts: { ...FIGMA_TAB_COUNTS, ...tabCounts },
  page: 1,
  size: 100,
});
