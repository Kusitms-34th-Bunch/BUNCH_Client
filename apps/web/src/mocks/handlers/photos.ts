import { HttpResponse, http } from 'msw';
import { toWireId } from '@/shared/api/client/ids';
import type { MockPhoto } from '../db/types';
import { mockDb } from '../db';
import { MOCK_MY_MEMBER_ID } from '../db/seed';
import { fail, ok } from '../lib/envelope';

const DEFAULT_PAGE_SIZE = 60;
const MAX_PAGE_SIZE = 100;

// 날짜 최신순, 같은 날짜는 시각 최신순, 시각까지 같으면 id 오름차순
// 날짜를 모르는 사진은 업로드 최신순(명세)이라 id 내림차순
const byNewest = (a: MockPhoto, b: MockPhoto) =>
  (b.capturedDate ?? '').localeCompare(a.capturedDate ?? '') ||
  (b.capturedTime ?? '').localeCompare(a.capturedTime ?? '') ||
  (a.capturedDate === null ? b.photoId - a.photoId : a.photoId - b.photoId);

const encodeCursor = (photoId: number) => btoa(String(photoId));
const decodeCursor = (cursor: string) => {
  try {
    const photoId = Number(atob(cursor));
    return Number.isSafeInteger(photoId) ? photoId : undefined;
  } catch {
    return undefined;
  }
};

// 없으면 undefined, 양의 정수가 아니면 NaN
const parsePositiveInt = (value: string | null) => {
  if (value === null) return undefined;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : NaN;
};

type PhotoListQuery = { memberId: number | undefined; cursor: string | undefined; size: number };

const parseListQuery = (url: URL): PhotoListQuery | undefined => {
  const memberId = parsePositiveInt(url.searchParams.get('memberId'));
  const size = parsePositiveInt(url.searchParams.get('size')) ?? DEFAULT_PAGE_SIZE;
  if (Number.isNaN(memberId) || Number.isNaN(size) || size > MAX_PAGE_SIZE) return undefined;
  return { memberId, cursor: url.searchParams.get('cursor') || undefined, size };
};

// 번치 접근 검사 뒤 정렬된 사진의 한 페이지를 만들고, 조건에 맞지 않으면 오류 응답을 돌려줌
const listPhotos = (
  bunchIdParam: string | readonly string[] | undefined,
  url: URL,
  dated: boolean,
) => {
  const bunchId = toWireId(bunchIdParam);
  const query = parseListQuery(url);
  if (bunchId === undefined || !query) return { error: fail(400, 'COMMON_001') };

  const { bunches, memberships, photos } = mockDb.get();
  if (!bunches.some((bunch) => bunch.id === bunchId)) return { error: fail(404, 'RESOURCE_001') };
  const bunchMemberships = memberships.filter((membership) => membership.bunchId === bunchId);
  if (!bunchMemberships.some((membership) => membership.memberId === MOCK_MY_MEMBER_ID)) {
    return { error: fail(403, 'AUTH_002') };
  }
  const { memberId } = query;
  if (
    memberId !== undefined &&
    !bunchMemberships.some((membership) => membership.memberId === memberId)
  ) {
    return { error: fail(400, 'COMMON_001') };
  }

  const matched = photos
    .filter(
      (photo) =>
        photo.bunchId === bunchId &&
        (photo.capturedDate !== null) === dated &&
        (memberId === undefined || photo.uploaderIds.includes(memberId)),
    )
    .sort(byNewest);

  let start = 0;
  if (query.cursor !== undefined) {
    const lastId = decodeCursor(query.cursor);
    const lastIndex = matched.findIndex((photo) => photo.photoId === lastId);
    if (lastIndex < 0) return { error: fail(400, 'COMMON_001') };
    start = lastIndex + 1;
  }
  const page = matched.slice(start, start + query.size);
  const last = page.at(-1);
  return {
    bunchId,
    totalCount: matched.length,
    page,
    nextCursor:
      start + query.size < matched.length && last ? encodeCursor(last.photoId) : undefined,
  };
};

const isPhotoIdList = (value: unknown): value is number[] =>
  Array.isArray(value) &&
  value.length > 0 &&
  value.every((id) => typeof id === 'number' && Number.isSafeInteger(id) && id > 0);

const MAX_PHOTOS_IN_BOX = 1000;
const MAX_PHOTOS_PER_BATCH = 50;
// 같은 uploadBatchId로 받은 요청 수(서버는 한 번에 50장까지만 받음)
const batchCounts = new Map<string, number>();
// 묶음 presign에서 이미 센 사진(해시). 같은 사진의 주소 재발급은 장수에 다시 세지 않음
const batchHashes = new Map<string, Set<string>>();

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
// 서버는 오늘(Asia/Seoul) 이후 날짜를 거절함('yyyy-MM-dd'라 문자열 비교로 충분)
const todayInSeoul = () => new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
const TIME = /^\d{2}:\d{2}:\d{2}$/;
const SHA256_HEX = /^[0-9a-f]{64}$/;
// 촬영 시각의 UTC 오프셋(±HH:mm, -12:00 ~ +14:00)과 원본 유형(서버 PR #153)
const SOURCE_TYPES = ['CAMERA', 'SCREENSHOT', 'SAVED_IMAGE', 'UNKNOWN'];
const isUtcOffset = (value: string) => {
  const match = /^([+-])(\d{2}):([0-5]\d)$/.exec(value);
  if (!match) return false;
  const minutes = Number(match[2]) * 60 + Number(match[3]);
  const signed = match[1] === '-' ? -minutes : minutes;
  return signed >= -12 * 60 && signed <= 14 * 60;
};

type UploadRequest = {
  uploadBatchId: string;
  capturedDate: string | null;
  capturedTime: string | null;
  /** 가공 전 원본 파일의 SHA-256(소문자 hex 64자). 있으면 같은 사진 판별에 업로드 파일 해시 대신 씀 */
  originalFileHash: string | null;
};

// 업로드 요청의 사진 정보 필드를 검사함. 올바르지 않으면 undefined(서버는 COMMON_001): 묶음 ID는 UUID, 시각은 날짜 없이 보낼 수 없음
// multipart(FormData)와 묶음 presign(JSON 항목) 모두 `get`으로 필드를 읽음
const parseUploadRequest = (get: ((name: string) => unknown) | undefined) => {
  if (!get) return undefined;
  const uploadBatchId = get('uploadBatchId');
  const capturedDate = get('capturedDate') ?? undefined;
  const capturedTime = get('capturedTime') ?? undefined;
  const originalFileHash = get('originalFileHash') ?? undefined;
  // 빈 문자열은 보내지 않은 것으로 봄(서버)
  const capturedUtcOffset = get('capturedUtcOffset') || undefined;
  const sourceType = get('sourceType') || undefined;
  if (typeof uploadBatchId !== 'string' || !UUID.test(uploadBatchId)) return undefined;
  if (
    capturedDate !== undefined &&
    (typeof capturedDate !== 'string' || !DATE.test(capturedDate))
  ) {
    return undefined;
  }
  if (
    capturedTime !== undefined &&
    (typeof capturedTime !== 'string' || !TIME.test(capturedTime))
  ) {
    return undefined;
  }
  if (capturedTime !== undefined && capturedDate === undefined) return undefined;
  if (
    originalFileHash !== undefined &&
    (typeof originalFileHash !== 'string' || !SHA256_HEX.test(originalFileHash))
  ) {
    return undefined;
  }
  if (
    capturedUtcOffset !== undefined &&
    !(typeof capturedUtcOffset === 'string' && isUtcOffset(capturedUtcOffset))
  ) {
    return undefined;
  }
  if (
    sourceType !== undefined &&
    !(typeof sourceType === 'string' && SOURCE_TYPES.includes(sourceType))
  ) {
    return undefined;
  }
  return {
    uploadBatchId,
    capturedDate: capturedDate ?? null,
    capturedTime: capturedTime ?? null,
    originalFileHash: originalFileHash ?? null,
  } satisfies UploadRequest;
};

const sha256Hex = async (file: Blob) => {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
};

// 번치가 없거나 내가 멤버가 아니면 오류 응답
const memberError = (bunchId: number) => {
  const { bunches, memberships } = mockDb.get();
  if (!bunches.some((bunch) => bunch.id === bunchId)) return fail(404, 'RESOURCE_001');
  const isMember = memberships.some(
    (membership) => membership.bunchId === bunchId && membership.memberId === MOCK_MY_MEMBER_ID,
  );
  return isMember ? undefined : fail(403, 'AUTH_002');
};

type StoreResult =
  | { photoId: number; result: 'STORED' | 'MERGED' | 'ALREADY_UPLOADED' }
  | { errorCode: 'PHOTO_001' };

// 같은 번치에 같은 해시의 사진이 있으면 합침: 내가 이미 올렸으면 ALREADY_UPLOADED, 다른 멤버가 올렸으면 MERGED(올린 사람에 내가 추가). 없으면 undefined
const mergeSamePhoto = (bunchId: number, contentHash: string) => {
  const same = mockDb
    .get()
    .photos.find((photo) => photo.bunchId === bunchId && photo.contentHash === contentHash);
  if (!same) return undefined;
  if (same.uploaderIds.includes(MOCK_MY_MEMBER_ID)) {
    return { photoId: same.photoId, result: 'ALREADY_UPLOADED' } as const;
  }
  mockDb.update((current) => ({
    ...current,
    photos: current.photos.map((photo) =>
      photo.photoId === same.photoId
        ? { ...photo, uploaderIds: [...photo.uploaderIds, MOCK_MY_MEMBER_ID] }
        : photo,
    ),
  }));
  return { photoId: same.photoId, result: 'MERGED' } as const;
};

// 사진함 1,000장은 새 사진만 막음(합치기는 허용)
const isBoxFull = (bunchId: number) =>
  mockDb.get().photos.filter((photo) => photo.bunchId === bunchId).length >= MAX_PHOTOS_IN_BOX;

// 같은 사진이면 합치고, 없으면 새로 저장(STORED). 사진함이 차면 PHOTO_001
const storePhoto = (bunchId: number, info: UploadRequest, contentHash: string): StoreResult => {
  const merged = mergeSamePhoto(bunchId, contentHash);
  if (merged) return merged;
  if (isBoxFull(bunchId)) return { errorCode: 'PHOTO_001' };

  const { photos } = mockDb.get();
  const bunchPhotos = photos.filter((photo) => photo.bunchId === bunchId);
  // 올린 파일은 보관하지 않고 시작 데이터의 사진 이미지로 대신 보임
  const sample = bunchPhotos[0] ?? photos[0];
  const photoId = Math.max(0, ...photos.map((photo) => photo.photoId)) + 1;
  mockDb.update((current) => ({
    ...current,
    photos: [
      ...current.photos,
      {
        photoId,
        bunchId,
        uploaderIds: [MOCK_MY_MEMBER_ID],
        capturedDate: info.capturedDate,
        capturedTime: info.capturedTime,
        thumbnailUrl: sample?.thumbnailUrl ?? '',
        imageUrl: sample?.imageUrl ?? '',
        contentHash,
      },
    ],
  }));
  return { photoId, result: 'STORED' };
};

/** 묶음 presign이 주는 저장소 주소의 출처(가짜). 이 주소로 오는 PUT은 아래 handler가 받음, CSP(securityHeaders.mjs)와 같은 값 */
export const MOCK_STORAGE_ORIGIN = 'https://storage.bunch.test';

// 백엔드가 버킷에 넣기로 한 CORS(PUT, content-type·x-amz-checksum-sha256 헤더)
const storageCors = (request: Request) => ({
  'Access-Control-Allow-Origin': request.headers.get('Origin') ?? '*',
  'Access-Control-Allow-Methods': 'PUT',
  'Access-Control-Allow-Headers': 'content-type, x-amz-checksum-sha256',
});

type UploadStatusBody = {
  uploadId: string;
  status: 'PRESIGNED' | 'PROCESSING' | 'READY' | 'FAILED';
  photoId?: number;
  result?: 'STORED' | 'MERGED' | 'ALREADY_UPLOADED';
  errorCode?: string;
};

type MockUpload = UploadStatusBody & {
  bunchId: number;
  info: UploadRequest;
  /** presign에 보낸 해시(원본 해시 우선). 없으면 PUT 받은 바이트로 계산 */
  contentHash: string | null;
  /** 저장소 PUT을 받았는지 */
  received: boolean;
};

// 묶음 presign으로 만든 업로드 세션
const uploads = new Map<string, MockUpload>();

/** 테스트 사이에 업로드 세션과 묶음별 장수를 비움(vitest.setup.ts) */
export const resetPhotoUploads = () => {
  uploads.clear();
  batchCounts.clear();
  batchHashes.clear();
};

const statusBody = ({ uploadId, status, photoId, result, errorCode }: MockUpload) =>
  ({
    uploadId,
    status,
    ...(photoId ? { photoId } : {}),
    ...(result ? { result } : {}),
    ...(errorCode ? { errorCode } : {}),
  }) satisfies UploadStatusBody;

// 저장소에 올라온 세션을 확정(같은 사진 합치기·한도 재확인). 이미 끝난 세션은 그대로(멱등)
const confirmUpload = (upload: MockUpload) => {
  if (upload.status !== 'PRESIGNED' || !upload.received || !upload.contentHash) return;
  const stored = storePhoto(upload.bunchId, upload.info, upload.contentHash);
  if ('errorCode' in stored)
    Object.assign(upload, { status: 'FAILED', errorCode: stored.errorCode });
  else Object.assign(upload, { status: 'READY', ...stored });
};

const isUuidList = (value: unknown): value is string[] =>
  Array.isArray(value) &&
  value.length > 0 &&
  value.length <= MAX_PHOTOS_PER_BATCH &&
  value.every((id) => typeof id === 'string' && UUID.test(id));

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

// 작성 중(DRAFT) 번들에 담긴 사진 ID(서버 PR #140의 usedInDraftBundle). 발행된 번들은 사진을 지워도 남으므로 세지 않음
const draftBundlePhotoIds = (bunchId: number) =>
  new Set(
    mockDb
      .get()
      .bundles.filter((bundle) => bundle.bunchId === bunchId && bundle.status === 'DRAFT')
      .flatMap((bundle) => bundle.photos.map((photo) => photo.photoId))
      .filter((photoId): photoId is number => photoId !== null),
  );

export const photoHandlers = [
  // GET /api/v1/bunches/{bunchId}/photos
  // 날짜를 아는 사진을 최신순으로(memberId로 올린 사람 필터, cursor 페이지)
  http.get('/api/bunches/:bunchId/photos', ({ params, request }) => {
    const result = listPhotos(params.bunchId, new URL(request.url), true);
    if (result.error) return result.error;
    const used = draftBundlePhotoIds(result.bunchId);
    return ok({
      totalCount: result.totalCount,
      photos: result.page.map((photo) => ({
        photoId: photo.photoId,
        thumbnailUrl: photo.thumbnailUrl,
        width: photo.width,
        height: photo.height,
        capturedDate: photo.capturedDate,
        capturedTime: photo.capturedTime,
        uploaderIds: photo.uploaderIds,
        usedInDraftBundle: used.has(photo.photoId),
      })),
      nextCursor: result.nextCursor,
    });
  }),

  // GET /api/v1/bunches/{bunchId}/photos/undated
  http.get('/api/bunches/:bunchId/photos/undated', ({ params, request }) => {
    const result = listPhotos(params.bunchId, new URL(request.url), false);
    if (result.error) return result.error;
    const used = draftBundlePhotoIds(result.bunchId);
    return ok({
      totalCount: result.totalCount,
      photos: result.page.map((photo) => ({
        photoId: photo.photoId,
        thumbnailUrl: photo.thumbnailUrl,
        width: photo.width,
        height: photo.height,
        uploaderIds: photo.uploaderIds,
        usedInDraftBundle: used.has(photo.photoId),
      })),
      nextCursor: result.nextCursor,
    });
  }),

  // POST /api/v1/bunches/{bunchId}/photos
  // 사진 1장 업로드(multipart: photo 파일 + uploadBatchId·capturedDate·capturedTime 별도 필드). 같은 번치에 같은 파일(바이트의 SHA-256)이 있으면 합침:
  // 내가 이미 올렸으면 ALREADY_UPLOADED, 다른 멤버가 올렸으면 MERGED(올린 사람에 내가 추가), 없으면 STORED
  // 한도(가짜 서버의 가정이며 서버 확인 전): 사진함 1,000장은 새 사진만(합치기는 허용), 같은 묶음 50장. 하루 100장(PHOTO_002)은 가짜 서버에서 흉내 내지 않음
  http.post('/api/bunches/:bunchId/photos', async ({ params, request }) => {
    const bunchId = toWireId(params.bunchId);
    if (bunchId === undefined) return fail(400, 'COMMON_001');
    const denied = memberError(bunchId);
    if (denied) return denied;

    const form = await request.formData().catch(() => null);
    const file = form?.get('photo');
    const upload = parseUploadRequest(form ? (name) => form.get(name) : undefined);
    // 서버는 JPEG만 받음
    if (!(file instanceof Blob) || file.size === 0 || file.type !== 'image/jpeg' || !upload) {
      return fail(400, 'COMMON_001');
    }

    const batchCount = batchCounts.get(upload.uploadBatchId) ?? 0;
    if (batchCount >= MAX_PHOTOS_PER_BATCH) return fail(409, 'PHOTO_003');

    // 원본 해시가 있으면 그 값으로, 없으면 업로드된 파일의 SHA-256으로 같은 사진을 판별함
    const stored = storePhoto(bunchId, upload, upload.originalFileHash ?? (await sha256Hex(file)));
    if ('errorCode' in stored) return fail(409, stored.errorCode);
    batchCounts.set(upload.uploadBatchId, batchCount + 1);
    return ok(stored);
  }),

  // POST /api/v1/bunches/{bunchId}/photos/presign/batch
  // 사진 1~50장의 저장소 업로드 주소를 한 번에 줌(#798). 사진별로 같은 사진이 있으면 바로 READY, 한도면 FAILED(errorCode), 아니면 PRESIGNED
  // 같은 사진 판별은 원본 해시 → fileHash 순. 둘 다 없으면 PUT 받은 바이트로 확정할 때 판별
  http.post('/api/bunches/:bunchId/photos/presign/batch', async ({ params, request }) => {
    const bunchId = toWireId(params.bunchId);
    if (bunchId === undefined) return fail(400, 'COMMON_001');
    const denied = memberError(bunchId);
    if (denied) return denied;

    const body: unknown = await request.json().catch(() => null);
    if (!isRecord(body) || !Array.isArray(body.photos)) return fail(400, 'COMMON_001');
    const photos = body.photos;
    if (photos.length === 0 || photos.length > MAX_PHOTOS_PER_BATCH) {
      return fail(400, 'COMMON_001');
    }
    const items = photos.map((photo) => {
      if (!isRecord(photo)) return undefined;
      const info = parseUploadRequest((name) =>
        name === 'uploadBatchId' ? body.uploadBatchId : photo[name],
      );
      const { clientKey, contentType, contentLength, fileHash } = photo;
      const valid =
        info &&
        typeof clientKey === 'string' &&
        contentType === 'image/jpeg' &&
        typeof contentLength === 'number' &&
        Number.isSafeInteger(contentLength) &&
        contentLength > 0 &&
        (fileHash === undefined || (typeof fileHash === 'string' && SHA256_HEX.test(fileHash)));
      return valid
        ? { info, clientKey, hash: info.originalFileHash ?? fileHash ?? null }
        : undefined;
    });
    if (!items.every((item) => item !== undefined)) return fail(400, 'COMMON_001');

    const results = items.map(({ info, clientKey, hash }) => {
      const batchCount = batchCounts.get(info.uploadBatchId) ?? 0;
      const counted = batchHashes.get(info.uploadBatchId) ?? new Set<string>();
      // 해시가 없으면 같은 사진인지 알 수 없어 새 사진으로 셈
      const reissue = hash !== null && counted.has(hash);
      if (!reissue && batchCount >= MAX_PHOTOS_PER_BATCH) {
        return { clientKey, status: 'FAILED', errorCode: 'PHOTO_003' };
      }
      const merged = hash ? mergeSamePhoto(bunchId, hash) : undefined;
      // 해시가 없으면 같은 사진일 수 있어(합치기는 한도와 무관) PUT 바이트로 확정할 때 판정
      if (!merged && hash && isBoxFull(bunchId)) {
        return { clientKey, status: 'FAILED', errorCode: 'PHOTO_001' };
      }
      if (!reissue) {
        batchCounts.set(info.uploadBatchId, batchCount + 1);
        if (hash) batchHashes.set(info.uploadBatchId, counted.add(hash));
      }
      if (merged) return { clientKey, status: 'READY', ...merged };

      const uploadId = crypto.randomUUID();
      uploads.set(uploadId, {
        uploadId,
        status: 'PRESIGNED',
        bunchId,
        info,
        contentHash: hash,
        received: false,
      });
      return {
        clientKey,
        status: 'PRESIGNED',
        uploadId,
        presignedUrl: `${MOCK_STORAGE_ORIGIN}/uploads/${uploadId}`,
        headers: { 'Content-Type': 'image/jpeg' },
        expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
      };
    });
    return ok({ results });
  }),

  // 저장소(R2) 버킷 CORS 흉내: 브라우저가 PUT 전에 보내는 preflight
  http.options(
    `${MOCK_STORAGE_ORIGIN}/uploads/:uploadId`,
    ({ request }) => new HttpResponse(null, { status: 204, headers: storageCors(request) }),
  ),

  // 저장소(R2) PUT 흉내: presign 주소로 온 바이트를 받았다고 표시. 해시가 없던 세션은 여기서 계산
  http.put(`${MOCK_STORAGE_ORIGIN}/uploads/:uploadId`, async ({ params, request }) => {
    const headers = storageCors(request);
    const upload = uploads.get(String(params.uploadId));
    if (!upload || upload.status !== 'PRESIGNED') {
      return new HttpResponse(null, { status: 403, headers });
    }
    const bytes = await request.blob();
    if (bytes.size === 0) return new HttpResponse(null, { status: 400, headers });
    upload.contentHash ??= await sha256Hex(bytes);
    upload.received = true;
    return new HttpResponse(null, { status: 200, headers });
  }),

  // POST /api/v1/bunches/{bunchId}/photos/complete/batch
  // 저장소에 올라온 세션을 확정해 현재 상태를 돌려줌(멱등). 가짜 서버는 확정과 처리를 바로 끝내 READY·FAILED로 줌
  http.post('/api/bunches/:bunchId/photos/complete/batch', async ({ params, request }) => {
    const bunchId = toWireId(params.bunchId);
    if (bunchId === undefined) return fail(400, 'COMMON_001');
    const denied = memberError(bunchId);
    if (denied) return denied;

    const body: unknown = await request.json().catch(() => null);
    if (!isRecord(body) || !isUuidList(body.uploadIds)) return fail(400, 'COMMON_001');
    const found = body.uploadIds.flatMap((id) => {
      const upload = uploads.get(id);
      return upload?.bunchId === bunchId ? [upload] : [];
    });
    found.forEach(confirmUpload);
    return ok({ uploads: found.map(statusBody) });
  }),

  // GET /api/v1/bunches/{bunchId}/photos/uploads?ids=...
  // 업로드 세션 여러 건의 상태. msw는 먼저 맞는 handler를 쓰므로 /photos/:photoId 앞에 둠
  http.get('/api/bunches/:bunchId/photos/uploads', ({ params, request }) => {
    const bunchId = toWireId(params.bunchId);
    if (bunchId === undefined) return fail(400, 'COMMON_001');
    const denied = memberError(bunchId);
    if (denied) return denied;

    const ids = new URL(request.url).searchParams.getAll('ids');
    if (!isUuidList(ids)) return fail(400, 'COMMON_001');
    const found = ids.flatMap((id) => {
      const upload = uploads.get(id);
      return upload?.bunchId === bunchId ? [upload] : [];
    });
    return ok({ uploads: found.map(statusBody) });
  }),

  // POST /api/v1/bunches/{bunchId}/photos/delete
  // 멤버는 내가 올린 사진만, 관리자는 모든 사진(docs/specs/photo-box.md 3.3.5). 합쳐진 사진은 내 표시만 빠지고 마지막 사람이 지우면 삭제
  http.post('/api/bunches/:bunchId/photos/delete', async ({ params, request }) => {
    const bunchId = toWireId(params.bunchId);
    const body: unknown = await request.json().catch(() => null);
    const photoIds = (body as { photoIds?: unknown } | null)?.photoIds;
    // 서버는 빈 목록·50개 초과·중복·1 미만 ID를 400 COMMON_001로 거절함
    if (
      bunchId === undefined ||
      !isPhotoIdList(photoIds) ||
      photoIds.length > 50 ||
      new Set(photoIds).size !== photoIds.length
    ) {
      return fail(400, 'COMMON_001');
    }

    const { memberships, photos } = mockDb.get();
    const myRole = memberships.find(
      (membership) => membership.bunchId === bunchId && membership.memberId === MOCK_MY_MEMBER_ID,
    )?.role;
    if (!myRole) return fail(403, 'AUTH_002');

    const targets = photos.filter(
      (photo) => photo.bunchId === bunchId && photoIds.includes(photo.photoId),
    );
    // 고른 사진 중 일부가 그사이 지워졌으면 아무것도 삭제하지 않고 사라진 사진 ID를 요청한 순서대로 알림
    const missingPhotoIds = photoIds.filter((id) => !targets.some((photo) => photo.photoId === id));
    if (missingPhotoIds.length > 0) return fail(409, 'PHOTO_004', { missingPhotoIds });
    const isAdmin = myRole !== 'MEMBER';
    if (!isAdmin && targets.some((photo) => !photo.uploaderIds.includes(MOCK_MY_MEMBER_ID))) {
      return fail(403, 'AUTH_002');
    }

    // 다른 업로더가 남은 합쳐진 사진은 내 표시만 빠짐
    // ponytail: 관리자가 남의 사진을 지우면 통째로 삭제한다고 가정, 서버 동작 확인 시 교체
    const keepsOthers = (photo: (typeof targets)[number]) =>
      photo.uploaderIds.includes(MOCK_MY_MEMBER_ID) && photo.uploaderIds.length > 1;
    const uploaderRemovedCount = targets.filter(keepsOthers).length;
    const deletedCount = targets.length - uploaderRemovedCount;

    // 사진이 사라지면 작성 중인 번들에서도 빠지고(서버 처리, 명세 3.3.5 로직 4), 사진이 0장이 된 초안은 삭제됨
    const vanishedIds = new Set(
      targets.filter((photo) => !keepsOthers(photo)).map((photo) => photo.photoId),
    );
    mockDb.update((current) => ({
      ...current,
      bundles: current.bundles.flatMap((bundle) => {
        if (bundle.status !== 'DRAFT') return [bundle];
        const remaining = bundle.photos.filter(
          (photo) => photo.photoId === null || !vanishedIds.has(photo.photoId),
        );
        if (remaining.length === bundle.photos.length) return [bundle];
        return remaining.length === 0 ? [] : [{ ...bundle, photos: remaining }];
      }),
      photos: current.photos.flatMap((photo) => {
        if (!targets.includes(photo)) return [photo];
        if (!keepsOthers(photo)) return [];
        return [
          { ...photo, uploaderIds: photo.uploaderIds.filter((id) => id !== MOCK_MY_MEMBER_ID) },
        ];
      }),
    }));
    return ok({ deletedCount, uploaderRemovedCount });
  }),

  // POST /api/v1/bunches/{bunchId}/photos/date
  // 고른 사진(1~50장, 중복 불가)의 촬영 날짜만 바꿈(시각 유지). 전부 성공 또는 전부 실패
  // 확인 순서(서버 명세): 입력·날짜 400 → 번치·소속 → 사라진 사진 409 PHOTO_004 → 권한 403 AUTH_002
  // clearDate: true면 capturedDate 없이 날짜 없음으로 되돌림(날짜 미확인 사진을 끌어 옮긴 것을 되돌릴 때)
  http.post('/api/bunches/:bunchId/photos/date', async ({ params, request }) => {
    const bunchId = toWireId(params.bunchId);
    const body = (await request.json().catch(() => null)) as {
      photoIds?: unknown;
      capturedDate?: unknown;
      clearDate?: unknown;
    } | null;
    const photoIds = body?.photoIds;
    const capturedDate = body?.capturedDate;
    const clearDate = body?.clearDate === true;
    if (
      bunchId === undefined ||
      !isPhotoIdList(photoIds) ||
      photoIds.length > 50 ||
      new Set(photoIds).size !== photoIds.length ||
      !(clearDate
        ? capturedDate === undefined
        : typeof capturedDate === 'string' &&
          DATE.test(capturedDate) &&
          capturedDate <= todayInSeoul())
    ) {
      return fail(400, 'COMMON_001');
    }

    const { bunches, memberships, photos } = mockDb.get();
    if (!bunches.some((bunch) => bunch.id === bunchId)) return fail(404, 'RESOURCE_001');
    const myRole = memberships.find(
      (membership) => membership.bunchId === bunchId && membership.memberId === MOCK_MY_MEMBER_ID,
    )?.role;
    if (!myRole) return fail(403, 'AUTH_002');

    const targets = photos.filter(
      (photo) => photo.bunchId === bunchId && photoIds.includes(photo.photoId),
    );
    const missingPhotoIds = photoIds.filter((id) => !targets.some((photo) => photo.photoId === id));
    if (missingPhotoIds.length > 0) return fail(409, 'PHOTO_004', { missingPhotoIds });
    // 일반 멤버가 다른 멤버만 올린 사진을 하나라도 섞으면 아무것도 바꾸지 않음(함께 올린 사진은 올린 멤버 누구라도 가능)
    const isAdmin = myRole !== 'MEMBER';
    if (!isAdmin && targets.some((photo) => !photo.uploaderIds.includes(MOCK_MY_MEMBER_ID))) {
      return fail(403, 'AUTH_002');
    }

    mockDb.update((current) => ({
      ...current,
      photos: current.photos.map((photo) =>
        targets.includes(photo)
          ? clearDate
            ? { ...photo, capturedDate: null, capturedTime: null }
            : { ...photo, capturedDate: capturedDate as string }
          : photo,
      ),
    }));
    return ok({ updatedCount: targets.length });
  }),

  // GET /api/v1/bunches/{bunchId}/photos/{photoId}
  // 원본 이미지 주소와 올린 사람(같은 사진을 함께 올린 멤버 모두). 날짜를 모르면 capturedDate는 생략
  // msw는 먼저 맞는 handler를 쓰므로 /photos/undated 뒤에 둠
  http.get('/api/bunches/:bunchId/photos/:photoId', ({ params }) => {
    const bunchId = toWireId(params.bunchId);
    const photoId = toWireId(params.photoId);
    if (bunchId === undefined || photoId === undefined) return fail(400, 'COMMON_001');

    const { bunches, memberships, members, photos } = mockDb.get();
    if (!bunches.some((bunch) => bunch.id === bunchId)) return fail(404, 'RESOURCE_001');
    const bunchMemberships = memberships.filter((membership) => membership.bunchId === bunchId);
    if (!bunchMemberships.some((membership) => membership.memberId === MOCK_MY_MEMBER_ID)) {
      return fail(403, 'AUTH_002');
    }
    const photo = photos.find((item) => item.bunchId === bunchId && item.photoId === photoId);
    if (!photo) return fail(404, 'RESOURCE_001');

    return ok({
      photoId: photo.photoId,
      imageUrl: photo.imageUrl,
      width: photo.width,
      height: photo.height,
      usedInDraftBundle: draftBundlePhotoIds(bunchId).has(photo.photoId),
      ...(photo.capturedDate ? { capturedDate: photo.capturedDate } : {}),
      uploaders: photo.uploaderIds.flatMap((memberId) => {
        const member = members.find((item) => item.memberId === memberId);
        return member ? [{ memberId, nickname: member.nickname, imageUrl: member.imageUrl }] : [];
      }),
    });
  }),
];
