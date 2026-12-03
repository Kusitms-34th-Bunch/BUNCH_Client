// 테스트 전용 번치 스팟 가짜 서버. 테스트에서 `vi.mock('@/api/spots/api', () => import('@/test/fakes/spots'))`로 끼움
// 날짜는 오늘 기준으로 만들어 상태(노출 중·예정·종료)가 늘 맞게 보임. 응답은 실제 api.ts처럼 화면 타입으로 돌려줌

import { ApiError } from '@app/api-core';
import type * as RealApi from '@/api/spots/api';
import {
  SPOT_STATUSES,
  type SpotDetail,
  type SpotInput,
  type SpotRow,
  type SpotsParams,
  type SpotsResult,
  type SpotStatus,
  type SpotTab,
} from '@/api/spots/types';
import { paginate, wait } from '@/test/fake';

type Seed = {
  name: string;
  intro: string;
  locationGuide: string;
  status: SpotStatus;
  /** 오늘 기준 노출 시작·종료 날짜(일). 임시 저장은 null */
  period: [number, number] | null;
  /** 등록일(오늘 기준 며칠 전) */
  createdDaysAgo: number;
  tags: string[];
  /** 고른 장소 주소. 장소를 아직 고르지 않은 임시 저장은 null */
  address: string | null;
  linkUrl: string | null;
  /** 노출 수(노출 예정·임시 저장은 0) */
  impressions: number;
  picks: number;
  clicks: number;
  hides: number;
};

// 처음 6개는 Figma 번치 스팟 목록(8377:126011) 예시이고 등록일도 그 순서(최신순, 모두 노출 시작 전). 탭 건수는 Figma와 같게 노출 중 3·노출 예정 1·임시 저장 2·종료 6
// 상태는 서버가 노출 기간으로 계산해 준다고 가정하고(9.4.2) 가짜 데이터는 기간과 맞는 상태를 고정값으로 둠
const SEEDS: Seed[] = [
  {
    name: '플로디스튜디오',
    intro: '도자기 원데이 클래스',
    locationGuide: '서울숲역 도보 7분, 뚝섬역 도보 9분',
    status: 'active',
    period: [-8, 12],
    createdDaysAgo: 9,
    tags: ['최대 4인', '1인 5-6만원', '예약 가능', '프라이빗 클래스'],
    address: '서울 성동구 서울숲2길 32-14 2층',
    linkUrl: 'https://flody.studio/oneday',
    impressions: 12480,
    picks: 128,
    clicks: 342,
    hides: 4,
  },
  {
    name: '한강 노을 피크닉존',
    intro: '여의도 피크닉 세트 대여',
    locationGuide: '여의나루역 도보 3분',
    status: 'active',
    period: [-8, 12],
    createdDaysAgo: 10,
    tags: ['2인 세트', '당일 대여'],
    address: '서울 영등포구 여의동로 330',
    linkUrl: null,
    impressions: 9520,
    picks: 211,
    clicks: 180,
    hides: 2,
  },
  {
    name: '오후의 조각',
    intro: '연남동 소규모 베이킹 클래스',
    locationGuide: '홍대입구역 도보 10분',
    status: 'active',
    period: [-13, 7],
    createdDaysAgo: 14,
    tags: ['최대 6인', '재료 포함'],
    address: '서울 마포구 연남로 28 1층',
    linkUrl: 'https://example.com/afternoon',
    impressions: 7310,
    picks: 96,
    clicks: 120,
    hides: 7,
  },
  {
    name: '모퉁이 서가',
    intro: '북카페・프라이빗 독서룸',
    locationGuide: '망원역 도보 5분',
    status: 'scheduled',
    period: [5, 35],
    createdDaysAgo: 15,
    tags: ['조용한 공간'],
    address: '서울 마포구 망원로 77 2층',
    linkUrl: null,
    impressions: 0,
    picks: 0,
    clicks: 0,
    hides: 0,
  },
  {
    name: '성수 보드게임 라운지',
    intro: '단체 보드게임 카페',
    locationGuide: '성수역 도보 4분',
    status: 'draft',
    period: null,
    createdDaysAgo: 16,
    tags: [],
    address: '서울 성동구 성수이로 88',
    linkUrl: null,
    impressions: 0,
    picks: 0,
    clicks: 0,
    hides: 0,
  },
  {
    name: '을지로 LP바',
    intro: '6인 프라이빗 룸',
    locationGuide: '을지로3가역 도보 2분',
    status: 'ended',
    period: [-62, -32],
    createdDaysAgo: 63,
    tags: ['6인 룸', '예약제'],
    address: '서울 중구 을지로 120',
    linkUrl: 'https://example.com/lp',
    impressions: 30210,
    picks: 342,
    clicks: 905,
    hides: 11,
  },
  {
    name: '망원 플라워 공방',
    intro: '꽃다발 원데이 클래스',
    locationGuide: '망원역 도보 8분',
    status: 'draft',
    period: null,
    createdDaysAgo: 64,
    tags: ['재료 포함'],
    address: null,
    linkUrl: null,
    impressions: 0,
    picks: 0,
    clicks: 0,
    hides: 0,
  },
  {
    name: '익선동 한옥 다실',
    intro: '전통차 시음 코스',
    locationGuide: '종로3가역 도보 6분',
    status: 'ended',
    period: [-50, -30],
    createdDaysAgo: 65,
    tags: ['2인부터'],
    address: '서울 종로구 수표로28길 21',
    linkUrl: null,
    impressions: 18420,
    picks: 205,
    clicks: 410,
    hides: 9,
  },
  {
    name: '문래 클라이밍짐',
    intro: '초보 볼더링 체험',
    locationGuide: '문래역 도보 5분',
    status: 'ended',
    period: [-45, -25],
    createdDaysAgo: 66,
    tags: ['장비 대여'],
    address: '서울 영등포구 도림로 430',
    linkUrl: 'https://example.com/climb',
    impressions: 15110,
    picks: 150,
    clicks: 320,
    hides: 5,
  },
  {
    name: '서촌 필름 사진관',
    intro: '흑백 증명사진 촬영',
    locationGuide: '경복궁역 도보 4분',
    status: 'ended',
    period: [-40, -20],
    createdDaysAgo: 67,
    tags: ['당일 인화'],
    address: '서울 종로구 자하문로 10',
    linkUrl: null,
    impressions: 11240,
    picks: 98,
    clicks: 230,
    hides: 3,
  },
  {
    name: '성수 캔들 공방',
    intro: '향 블렌딩 캔들 만들기',
    locationGuide: '성수역 도보 6분',
    status: 'ended',
    period: [-35, -15],
    createdDaysAgo: 68,
    tags: ['최대 8인'],
    address: '서울 성동구 연무장길 15',
    linkUrl: null,
    impressions: 9830,
    picks: 87,
    clicks: 190,
    hides: 6,
  },
  {
    name: '합정 재즈 라이브',
    intro: '금요일 밤 재즈 공연',
    locationGuide: '합정역 도보 3분',
    status: 'ended',
    period: [-30, -10],
    createdDaysAgo: 69,
    tags: ['예약 필수'],
    address: '서울 마포구 양화로 45',
    linkUrl: 'https://example.com/jazz',
    impressions: 13620,
    picks: 176,
    clicks: 288,
    hides: 8,
  },
];

// 등록된 스팟의 대표 사진 자리(파일 없이 색 사진). 임시 저장은 사진 없음
const PHOTO_COLORS = ['#6f8f6a', '#8a7a6b', '#6b7f8f', '#8f6b7d'];
const fakePhoto = (index: number) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350"><rect width="1080" height="1350" fill="${PHOTO_COLORS[index % PHOTO_COLORS.length]}"/></svg>`)}`;

const dayAt = (offset: number, hours: number, minutes: number) => {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  date.setHours(hours, minutes, 0, 0);
  return date.toISOString();
};

const createDetail = (seed: Seed, index: number): SpotDetail => {
  const withData = seed.status === 'active' || seed.status === 'ended';
  return {
    id: String(12 - index).padStart(4, '0'),
    name: seed.name,
    intro: seed.intro,
    locationGuide: seed.locationGuide,
    thumbnailUrl: seed.status === 'draft' ? null : fakePhoto(index),
    status: seed.status,
    // 노출 시작 00:00, 종료 23:59(기능명세 9.4.9 로직 1)
    startAt: seed.period ? dayAt(seed.period[0], 0, 0) : null,
    endAt: seed.period ? dayAt(seed.period[1], 23, 59) : null,
    pickCount: seed.status === 'draft' ? null : seed.picks,
    hiddenCount: seed.status === 'draft' ? null : seed.hides,
    createdAt: dayAt(-seed.createdDaysAgo, 10, index),
    tags: seed.tags,
    place:
      seed.address === null
        ? null
        : { provider: 'kakao', id: `place-${index}`, name: seed.name, address: seed.address },
    linkUrl: seed.linkUrl,
    metrics: withData
      ? {
          impressions: seed.impressions,
          picks: seed.picks,
          clicks: seed.clicks,
          hides: seed.hides,
        }
      : null,
    history:
      index === 0
        ? [
            {
              at: dayAt(-6, 14, 5),
              type: '수정',
              detail: "홍보 문구 '뭉쳐봐요' → '여기서 뭉쳐봐요!'",
            },
          ]
        : [],
  };
};

const createSeed = () => SEEDS.map((seed, index) => createDetail(seed, index));

let spots = createSeed();

/** 테스트마다 처음 데이터로 되돌림 */
export const resetFakeSpots = () => {
  spots = createSeed();
};

const toRow = ({
  tags: _tags,
  place: _place,
  linkUrl: _linkUrl,
  metrics: _metrics,
  history: _history,
  ...row
}: SpotDetail): SpotRow => row;

// 조회 조건별 검색(기능명세 9.4.3 로직 1): 전체는 장소명·위치 안내 중 하나라도
const matches = (spot: SpotDetail, field: SpotsParams['field'], query: string) => {
  if (query === '') return true;
  const inName = spot.name.includes(query);
  const inLocation = spot.locationGuide.includes(query);
  return field === 'name' ? inName : field === 'location' ? inLocation : inName || inLocation;
};

/** 목록. 서버처럼 검색은 선택한 탭 안에서, 탭 건수는 검색어와 관계없는 상태별 전체 건수 */
export async function getSpots(params: SpotsParams, signal?: AbortSignal): Promise<SpotsResult> {
  await wait(signal);
  const tabCounts = Object.fromEntries([
    ['all', spots.length],
    ...SPOT_STATUSES.map((status: SpotStatus) => [
      status,
      spots.filter((spot) => spot.status === status).length,
    ]),
  ]) as Record<SpotTab, number>;
  const rows = spots
    .filter((spot) => params.tab === 'all' || spot.status === params.tab)
    .filter((spot) => matches(spot, params.field, params.q.trim()))
    .sort((a, b) => {
      const diff = Date.parse(b.createdAt) - Date.parse(a.createdAt);
      return params.sort === 'oldest' ? -diff : diff;
    })
    .map(toRow);
  return { ...paginate(rows, params.page, params.size), tabCounts };
}

const findSpot = (id: string) => {
  const spot = spots.find((item) => item.id === id);
  if (!spot) {
    throw new ApiError({
      message: '없는 스팟',
      category: 'server',
      status: 404,
      code: 'RESOURCE_001',
    });
  }
  return spot;
};

export async function getSpotDetail(id: string, signal?: AbortSignal): Promise<SpotDetail> {
  await wait(signal);
  return structuredClone(findSpot(id));
}

/**
 * 노출 중지(기능명세 9.4.14): 상태를 「종료」로. 노출 중이었으면 노출 종료일을 오늘로
 * 이미 종료됐거나 임시 저장이면 실제 서버처럼 409 ADMIN_003(낡은 화면에서 누른 경우)
 */
export async function stopSpot(id: string): Promise<void> {
  await wait();
  const spot = findSpot(id);
  if (spot.status !== 'active' && spot.status !== 'scheduled') {
    throw new ApiError({
      message: '중지할 수 없음',
      category: 'server',
      status: 409,
      code: 'ADMIN_003',
    });
  }
  if (spot.status === 'active') spot.endAt = dayAt(0, 23, 59);
  // 노출 예정에서 중지하면 노출된 적이 없어 성과는 0
  spot.metrics ??= { impressions: 0, picks: 0, clicks: 0, hides: 0 };
  spot.status = 'ended';
}

// 올린 사진은 실제로는 서버 저장소 주소. 가짜는 파일을 data URL로 읽어 화면 안에서만 보임
const readAsDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === 'string'
        ? resolve(reader.result)
        : reject(new Error('사진 읽기 실패'));
    reader.onerror = () => reject(reader.error ?? new Error('사진 읽기 실패'));
    reader.readAsDataURL(file);
  });

const nextId = () =>
  String(Math.max(0, ...spots.map((spot) => Number(spot.id))) + 1).padStart(4, '0');

// 서버 날짜(YYYY-MM-DD) ↔ 화면 시각. 가짜는 브라우저 시간대로 둠(테스트가 오늘을 브라우저 시간대로 셈)
const fromDate = (date: string | null, hours: number, minutes: number) => {
  if (date === null) return null;
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year ?? 0, (month ?? 1) - 1, day ?? 1, hours, minutes).toISOString();
};
const pad = (value: number) => String(value).padStart(2, '0');
const toDate = (iso: string | null) => {
  if (iso === null) return null;
  const date = new Date(iso);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

const applyInput = async (spot: SpotDetail, input: SpotInput) => {
  // 새 사진을 보내지 않으면 기존 사진 유지, 지웠으면 없앰(removePhoto)
  if (input.photoFile) spot.thumbnailUrl = await readAsDataUrl(input.photoFile);
  else if (!input.hasPhoto) spot.thumbnailUrl = null;
  spot.name = input.name;
  spot.intro = input.intro;
  spot.tags = [...input.tags];
  spot.place = input.place;
  spot.locationGuide = input.locationGuide;
  spot.linkUrl = input.linkUrl;
  spot.startAt = fromDate(input.startDate, 0, 0);
  spot.endAt = fromDate(input.endDate, 23, 59);
};

const createEmpty = (): SpotDetail => ({
  id: nextId(),
  name: '',
  intro: '',
  locationGuide: '',
  thumbnailUrl: null,
  status: 'draft',
  startAt: null,
  endAt: null,
  pickCount: null,
  hiddenCount: null,
  createdAt: new Date().toISOString(),
  tags: [],
  place: null,
  linkUrl: null,
  metrics: null,
  history: [],
});

/** 노출 기간으로 상태 계산(기능명세 9.4.12 상세 동작 5). 실제로는 서버 몫 */
const statusByPeriod = (startAt: string): SpotStatus =>
  Date.parse(startAt) <= Date.now() ? 'active' : 'scheduled';

const invalid = (message: string) =>
  new ApiError({ message, category: 'server', status: 400, code: 'COMMON_001' });

const findDraft = (id: string) => {
  const spot = findSpot(id);
  if (spot.status !== 'draft') throw invalid(`임시 저장이 아님: ${id}`);
  return spot;
};

/**
 * 임시 저장(기능명세 9.4.11 상세 동작 4). 이어서 작성 중이면 같은 임시 저장을 고침
 * 받은 ID로 다시 저장하면 새로 만들지 않음
 */
export async function saveSpotDraft(input: SpotInput, draftId: string | null): Promise<string> {
  await wait();
  const spot = draftId === null ? createEmpty() : findDraft(draftId);
  await applyInput(spot, input);
  if (draftId === null) spots.push(spot);
  return spot.id;
}

const isComplete = (input: SpotInput) =>
  input.hasPhoto &&
  input.name.trim() !== '' &&
  input.intro.trim() !== '' &&
  input.place !== null &&
  input.locationGuide.trim() !== '' &&
  input.startDate !== null &&
  input.endDate !== null;

/** 등록(기능명세 9.4.12 「예」). 이어서 작성한 임시 저장이면 그 스팟을 등록으로 바꿈(ID 유지) */
export async function registerSpot(input: SpotInput, draftId: string | null): Promise<string> {
  await wait();
  if (!isComplete(input)) throw invalid('필수 항목 누락');
  const spot = draftId === null ? createEmpty() : findDraft(draftId);
  await applyInput(spot, input);
  spot.status = statusByPeriod(spot.startAt ?? '');
  spot.createdAt = new Date().toISOString();
  spot.pickCount = 0;
  spot.hiddenCount = 0;
  spot.metrics =
    spot.status === 'active' ? { impressions: 0, picks: 0, clicks: 0, hides: 0 } : null;
  if (draftId === null) spots.push(spot);
  return spot.id;
}

// 변경 이력에 남기는 항목(사진은 새로 골랐을 때만 「대표 사진 변경」)
type HistoryFields = Omit<SpotInput, 'photoFile' | 'hasPhoto'>;
const HISTORY_LABEL = {
  name: '장소명',
  intro: '한 줄 소개',
  tags: '태그',
  place: '장소',
  locationGuide: '위치 안내',
  linkUrl: '연결 링크',
  startDate: '노출 시작일',
  endDate: '노출 종료일',
} as const satisfies Record<keyof HistoryFields, string>;

const before = (spot: SpotDetail): HistoryFields => ({
  name: spot.name,
  intro: spot.intro,
  tags: spot.tags,
  place: spot.place,
  locationGuide: spot.locationGuide,
  linkUrl: spot.linkUrl,
  startDate: toDate(spot.startAt),
  endDate: toDate(spot.endAt),
});

// 변경 이력 내용은 서버가 만든다고 보고 가짜 요청에서만 씀(예: 장소명 'A' → 'B')
const historyText = (previous: HistoryFields, next: SpotInput) =>
  [
    ...(next.photoFile ? ['대표 사진 변경'] : []),
    ...(Object.keys(HISTORY_LABEL) as (keyof HistoryFields)[])
      .filter((key) => JSON.stringify(previous[key]) !== JSON.stringify(next[key]))
      .map((key) => {
        const label = HISTORY_LABEL[key];
        const from = previous[key];
        const to = next[key];
        return typeof from === 'string' && typeof to === 'string'
          ? `${label} '${from}' → '${to}'`
          : `${label} 변경`;
      }),
  ].join(', ');

/**
 * 수정(기능명세 9.4.13 상세 동작 3). 노출 중이면 시작일을 바꿀 수 없고, 바뀐 내용을 변경 이력에 남김
 * 임시 저장은 수정이 아니라 이어서 작성(registerSpot·saveSpotDraft)
 */
export async function updateSpot(id: string, input: SpotInput): Promise<string> {
  await wait();
  const spot = findSpot(id);
  // 종료(기간 만료·중지)는 고칠 수 없음(기능명세 9.4.13 로직 4, 중지한 스팟은 다시 노출 불가 9.4.14 로직 2)
  if ((spot.status !== 'active' && spot.status !== 'scheduled') || !isComplete(input)) {
    throw invalid('수정할 수 없는 값');
  }
  if (spot.status === 'active' && input.startDate !== toDate(spot.startAt)) {
    throw invalid('노출 중인 스팟의 시작일은 바꿀 수 없음');
  }
  const detail = historyText(before(spot), input);
  await applyInput(spot, input);
  // 노출 예정은 기간으로 다시 계산(실제로는 서버 몫)
  if (spot.status === 'scheduled') spot.status = statusByPeriod(spot.startAt ?? '');
  if (spot.status === 'active') spot.metrics ??= { impressions: 0, picks: 0, clicks: 0, hides: 0 };
  if (detail !== '') {
    spot.history = [{ at: new Date().toISOString(), type: '수정', detail }, ...spot.history];
  }
  return spot.id;
}

// 실제 api.ts와 같은 함수 모양인지 컴파일 때 확인(vi.mock 팩토리는 타입 검사를 받지 않음)
const apiShape = {
  getSpots,
  getSpotDetail,
  stopSpot,
  saveSpotDraft,
  registerSpot,
  updateSpot,
} satisfies typeof RealApi;
void apiShape;
