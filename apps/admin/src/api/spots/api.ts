// 번치 스팟 요청 함수(React·TanStack Query와 무관). 서버 응답을 zod로 검사하고 화면 타입으로 바꿈
// 기능명세 9.4, API 명세 「어드민 번치 스팟」, 백엔드 확인 대기 항목은 spots.spec.md 「API 계약」

import type { operations } from '@app/api-core/generated';
import { PhotoTooLargeError, shrinkPhoto, UPLOAD_MAX_BYTES } from '@/lib/photo';
import type {
  SpotDetail,
  SpotInput,
  SpotsParams,
  SpotsResult,
  SpotSearchField,
  SpotTab,
} from './types';
import { requestData } from '../http';
import { toSpotDetail, toSpotRequest, toSpotRow } from './mappers';
import { emptySchema, savedSpotSchema, spotDetailSchema, spotListSchema } from './schemas';

// 서버 query 값은 생성 타입에서(Swagger enum이 바뀌면 typecheck가 잡음)
type ListQuery = NonNullable<operations['list_3']['parameters']['query']>;

const TAB_TO_SERVER: Record<SpotTab, NonNullable<ListQuery['status']>> = {
  all: 'ALL',
  active: 'LIVE',
  scheduled: 'SCHEDULED',
  draft: 'DRAFT',
  ended: 'ENDED',
};
const FIELD_TO_SERVER: Record<SpotSearchField, NonNullable<ListQuery['searchField']>> = {
  all: 'ALL',
  name: 'NAME',
  location: 'LOCATION_GUIDE',
};
// 서버 한도(API 명세): 한 페이지 최대 100행, 검색어 최대 50자
const MAX_PAGE_SIZE = 100;
const MAX_QUERY_LENGTH = 50;

const withSignal = (signal?: AbortSignal) => (signal ? { signal } : {});

/** 번치 스팟 목록(`GET /api/v1/admin/spots`, 9.4.2~9.4.4). 검색은 선택한 탭 안에서, 탭 건수는 검색어와 관계없음 */
export async function getSpots(params: SpotsParams, signal?: AbortSignal): Promise<SpotsResult> {
  const size = Math.min(MAX_PAGE_SIZE, params.size);
  const searchParams: Record<string, string | number> = {
    status: TAB_TO_SERVER[params.tab],
    searchField: FIELD_TO_SERVER[params.field],
    sort: params.sort === 'oldest' ? 'OLDEST' : 'LATEST',
    page: params.page,
    size,
  };
  const query = params.q.trim().slice(0, MAX_QUERY_LENGTH);
  if (query !== '') searchParams.query = query;
  const data = await requestData('v1/admin/spots', spotListSchema, 'adminSpots', {
    searchParams,
    ...withSignal(signal),
  });
  const { live, ...tabCounts } = data.tabCounts;
  return {
    items: data.items.map(toSpotRow),
    total: data.totalCount,
    pageCount: Math.max(1, Math.ceil(data.totalCount / size)),
    tabCounts: { ...tabCounts, active: live },
  };
}

/** 번치 스팟 상세(`GET /api/v1/admin/spots/{spotId}`, 9.4.13). 없는 ID는 404 RESOURCE_001 */
export async function getSpotDetail(id: string, signal?: AbortSignal): Promise<SpotDetail> {
  const data = await requestData(
    `v1/admin/spots/${encodeURIComponent(id)}`,
    spotDetailSchema,
    'adminSpotDetail',
    withSignal(signal),
  );
  return toSpotDetail(data);
}

/** 노출 중지(`POST /api/v1/admin/spots/{spotId}/stop`, 9.4.14). 이미 종료·임시 저장이면 409 ADMIN_003 */
export async function stopSpot(id: string): Promise<void> {
  await requestData(`v1/admin/spots/${encodeURIComponent(id)}/stop`, emptySchema, 'adminSpotStop', {
    method: 'post',
  });
}

/**
 * 저장 요청 본문(multipart: spot JSON 파트 + photo 파트). 사진은 새로 골랐을 때만 보냄(수정에서 빼면 기존 사진 유지)
 * 큰 사진은 배포 요청 한도 때문에 브라우저에서 줄여 보냄(`shrinkPhoto`)
 */
const spotFormData = async (input: SpotInput, mode: 'DRAFT' | 'REGISTER', removePhoto: boolean) => {
  const body = new FormData();
  body.append(
    'spot',
    new Blob([JSON.stringify(toSpotRequest(input, mode, removePhoto))], {
      type: 'application/json',
    }),
  );
  if (input.photoFile) {
    const photo = await shrinkPhoto(input.photoFile);
    // 줄이지 못한 큰 원본은 배포 요청 한도에 막히므로 보내지 않고 실패 처리(안내는 공통 오류)
    if (photo.size > UPLOAD_MAX_BYTES) throw new PhotoTooLargeError();
    body.append('photo', photo);
  }
  return body;
};

/**
 * 새로 저장(`POST /api/v1/admin/spots`) 또는 임시 저장 이어 쓰기(`PUT /api/v1/admin/spots/{spotId}`)
 * 이어 쓸 때 사진을 지웠으면 removePhoto. 400 COMMON_001(값 오류)·503 PHOTO_007(사진 저장 실패)은 공통 오류
 * 응답은 스팟 ID만 씀(명세와 Swagger의 저장 응답 필드가 달라, 상세는 다시 받음). 저장된 스팟 ID를 돌려줌
 */
const saveSpot = async (input: SpotInput, mode: 'DRAFT' | 'REGISTER', spotId: string | null) => {
  const body = await spotFormData(input, mode, spotId !== null && !input.hasPhoto);
  const data = await requestData(
    spotId === null ? 'v1/admin/spots' : `v1/admin/spots/${encodeURIComponent(spotId)}`,
    savedSpotSchema,
    mode === 'DRAFT' ? 'adminSpotDraft' : 'adminSpotRegister',
    { method: spotId === null ? 'post' : 'put', body },
  );
  return String(data.id);
};

/** 임시 저장(9.4.11). 처음이면 새로 만들고, 받은 ID로 다시 저장하면 같은 임시 저장을 고침 */
export async function saveSpotDraft(input: SpotInput, draftId: string | null): Promise<string> {
  return saveSpot(input, 'DRAFT', draftId);
}

/** 등록(9.4.12). 이어서 작성한 임시 저장이면 그 ID로 등록(ID 유지) */
export async function registerSpot(input: SpotInput, draftId: string | null): Promise<string> {
  return saveSpot(input, 'REGISTER', draftId);
}

/** 등록한 스팟 수정(`PUT …/spots/{spotId}` mode REGISTER, 9.4.13 상세 동작 3). 노출 중 시작일 변경·중지한 스팟 재노출은 서버가 막음 */
export async function updateSpot(id: string, input: SpotInput): Promise<string> {
  return saveSpot(input, 'REGISTER', id);
}
