// TODO(API 연결 전 임시, #681): 번치 스팟 가짜 요청. API가 나오면 api.ts에 실제 요청을 쓰고 이 파일을 지움(spots.spec.md 「임시 동작」)
import { paginate, wait } from '../fake';
import {
  SPOT_STATUSES,
  type SpotDetail,
  type SpotInput,
  type SpotRow,
  type SpotsParams,
  type SpotsResult,
  type SpotStatus,
  type SpotTab,
} from './types';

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
        : { id: `place-${index}`, name: seed.name, address: seed.address },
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

const createSeed = () => SEEDS.map(createDetail);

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

export async function getSpots(params: SpotsParams, signal?: AbortSignal): Promise<SpotsResult> {
  await wait(signal);
  const searched = spots.filter((spot) => matches(spot, params.field, params.q));
  const tabCounts = Object.fromEntries([
    ['all', searched.length],
    ...SPOT_STATUSES.map((status) => [
      status,
      searched.filter((spot) => spot.status === status).length,
    ]),
  ]) as Record<SpotTab, number>;
  const rows = searched
    .filter((spot) => params.tab === 'all' || spot.status === params.tab)
    .sort((a, b) => {
      const diff = Date.parse(b.createdAt) - Date.parse(a.createdAt);
      return params.sort === 'oldest' ? -diff : diff;
    })
    .map(toRow);
  return { ...paginate(rows, params.page, params.size), tabCounts };
}

const findSpot = (id: string) => {
  const spot = spots.find((item) => item.id === id);
  if (!spot) throw new Error(`번치 스팟 없음: ${id}`);
  return spot;
};

export async function getSpotDetail(id: string, signal?: AbortSignal): Promise<SpotDetail> {
  await wait(signal);
  return structuredClone(findSpot(id));
}

/**
 * 노출 중지(기능명세 9.4.14): 상태를 「종료」로. 노출 중이었으면 노출 종료 시각을 지금으로
 * 이미 종료됐거나 임시 저장이면 거절(낡은 화면에서 누른 경우)
 */
export async function stopSpot(id: string): Promise<void> {
  await wait();
  const spot = findSpot(id);
  if (spot.status !== 'active' && spot.status !== 'scheduled') {
    throw new Error('중지할 수 없는 스팟');
  }
  if (spot.status === 'active') spot.endAt = new Date().toISOString();
  // 노출 예정에서 중지하면 노출된 적이 없어 성과는 0
  spot.metrics ??= { impressions: 0, picks: 0, clicks: 0, hides: 0 };
  spot.status = 'ended';
}

// 사진 업로드: 실제로는 서버에 올리고 주소를 받음. 가짜는 파일을 data URL로 읽어 화면 안에서만 보임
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

/** 대표 사진 올리기(기능명세 9.4.6). 형식·크기는 화면이 먼저 검사 */
export async function uploadSpotPhoto(file: File): Promise<string> {
  await wait();
  return readAsDataUrl(file);
}

const nextId = () =>
  String(Math.max(0, ...spots.map((spot) => Number(spot.id))) + 1).padStart(4, '0');

const applyInput = (spot: SpotDetail, input: SpotInput) => {
  spot.thumbnailUrl = input.photoUrl;
  spot.name = input.name;
  spot.intro = input.intro;
  spot.tags = [...input.tags];
  spot.place = input.place;
  spot.locationGuide = input.locationGuide;
  spot.linkUrl = input.linkUrl;
  spot.startAt = input.startAt;
  spot.endAt = input.endAt;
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

const findDraft = (id: string) => {
  const spot = findSpot(id);
  if (spot.status !== 'draft') throw new Error(`임시 저장이 아님: ${id}`);
  return spot;
};

/**
 * 임시 저장(기능명세 9.4.11 상세 동작 4). 이어서 작성 중이면 같은 임시 저장을 고침
 * 받은 ID로 다시 저장하면 새로 만들지 않음
 */
export async function saveSpotDraft(input: SpotInput, draftId: string | null): Promise<string> {
  await wait();
  const spot = draftId === null ? createEmpty() : findDraft(draftId);
  applyInput(spot, input);
  if (draftId === null) spots.push(spot);
  return spot.id;
}

const isComplete = (input: SpotInput) =>
  input.photoUrl !== null &&
  input.name.trim() !== '' &&
  input.intro.trim() !== '' &&
  input.place !== null &&
  input.locationGuide.trim() !== '' &&
  input.startAt !== null &&
  input.endAt !== null;

/** 등록(기능명세 9.4.12 「예」). 이어서 작성한 임시 저장이면 그 스팟을 등록으로 바꿈 */
export async function registerSpot(input: SpotInput, draftId: string | null): Promise<string> {
  await wait();
  if (!isComplete(input) || input.startAt === null) throw new Error('필수 항목 누락');
  const spot = draftId === null ? createEmpty() : findDraft(draftId);
  applyInput(spot, input);
  spot.status = statusByPeriod(input.startAt);
  spot.createdAt = new Date().toISOString();
  spot.pickCount = 0;
  spot.hiddenCount = 0;
  spot.metrics =
    spot.status === 'active' ? { impressions: 0, picks: 0, clicks: 0, hides: 0 } : null;
  if (draftId === null) spots.push(spot);
  return spot.id;
}

const HISTORY_LABEL = {
  photoUrl: '대표 사진',
  name: '장소명',
  intro: '한 줄 소개',
  tags: '태그',
  place: '장소',
  locationGuide: '위치 안내',
  linkUrl: '연결 링크',
  startAt: '노출 시작일',
  endAt: '노출 종료일',
} as const satisfies Record<keyof SpotInput, string>;

const before = (spot: SpotDetail): SpotInput => ({
  photoUrl: spot.thumbnailUrl,
  name: spot.name,
  intro: spot.intro,
  tags: spot.tags,
  place: spot.place,
  locationGuide: spot.locationGuide,
  linkUrl: spot.linkUrl,
  startAt: spot.startAt,
  endAt: spot.endAt,
});

// 변경 이력 내용은 서버가 만든다고 보고 가짜 요청에서만 씀(예: 장소명 'A' → 'B')
const historyText = (previous: SpotInput, next: SpotInput) =>
  (Object.keys(HISTORY_LABEL) as (keyof SpotInput)[])
    .filter((key) => JSON.stringify(previous[key]) !== JSON.stringify(next[key]))
    .map((key) => {
      const label = HISTORY_LABEL[key];
      const from = previous[key];
      const to = next[key];
      return typeof from === 'string' && typeof to === 'string'
        ? `${label} '${from}' → '${to}'`
        : `${label} 변경`;
    })
    .join(', ');

/**
 * 수정(기능명세 9.4.13 상세 동작 3). 노출 중이면 시작일을 바꿀 수 없고, 바뀐 내용을 변경 이력에 남김
 * 종료된 스팟도 고칠 수 있고 종료 시각을 지금 이후로 바꾸면 기간에 따라 노출 중·노출 예정으로 돌아감
 * 임시 저장은 수정이 아니라 이어서 작성(registerSpot·saveSpotDraft)
 */
export async function updateSpot(id: string, input: SpotInput): Promise<void> {
  await wait();
  const spot = findSpot(id);
  if (spot.status === 'draft' || !isComplete(input) || input.startAt === null) {
    throw new Error('수정할 수 없는 값');
  }
  if (spot.status === 'active' && input.startAt !== spot.startAt) {
    throw new Error('노출 중인 스팟의 시작일은 바꿀 수 없음');
  }
  const detail = historyText(before(spot), input);
  // 종료일을 실제로 바꿨을 때만 다시 노출(중지한 노출 예정 스팟은 미래 기간이 남아 있어 문구만 고쳐도 풀리지 않게)
  const endChanged = input.endAt !== spot.endAt;
  applyInput(spot, input);
  // 노출 예정은 기간으로 다시 계산. 종료된 스팟도 종료 시각을 지금 이후로 바꾸면 다시 노출(2026-12-03 사용자 결정, 실제로는 서버 몫)
  const reopened =
    spot.status === 'ended' &&
    endChanged &&
    input.endAt !== null &&
    Date.parse(input.endAt) > Date.now();
  if (spot.status === 'scheduled' || reopened) spot.status = statusByPeriod(input.startAt);
  if (spot.status === 'active') spot.metrics ??= { impressions: 0, picks: 0, clicks: 0, hides: 0 };
  if (detail !== '') {
    spot.history = [{ at: new Date().toISOString(), type: '수정', detail }, ...spot.history];
  }
}
