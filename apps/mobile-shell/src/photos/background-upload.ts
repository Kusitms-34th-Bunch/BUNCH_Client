import {
  MAX_UPLOAD_RESPONSE_BODY,
  MAX_UPLOAD_THUMBNAIL_DATA_URL,
  uploadPickedPhotosParamsSchema,
  type PickedPhoto,
  type PickedPhotoUpload,
} from '@app/bridge';
import { requireOptionalNativeModule } from 'expo';
import * as LegacyFileSystem from 'expo-file-system/legacy';
import { AppState, Platform } from 'react-native';
import { toAppWebUrl } from '../web-view/app-web-url';
import { shellUserAgentName } from '../web-view/user-agent';
import { photoThumbnail, preparePickedPhoto } from './gallery-upload';
import { getPickedPhoto, type PreparedPhoto } from './picked-photos';
import { uploadActivity } from './upload-activity';
import {
  clampBody,
  isOkStatus,
  isStorageUrl,
  parsePresignResults,
  PRESIGN_CHUNK,
  presignBody,
  presignPath,
  storedUpload,
} from './upload-batch';

type UploadSessionModule = {
  postJson(url: string, body: string, userAgent: string): Promise<{ status: number; body: string }>;
  beginBackgroundTask(): number;
  endBackgroundTask(id: number): void;
};
const UploadSession = requireOptionalNativeModule<UploadSessionModule>('UploadSession');

// WebView와 같은 테스터 표시(BFF가 쿠키 이름·백엔드를 고르는 기준, #581)
const STAGING_MARK = shellUserAgentName(process.env.EXPO_PUBLIC_API_ENV);
const USER_AGENT = STAGING_MARK ? `Bunch ${STAGING_MARK}` : 'Bunch';

type Post = (event: PickedPhotoUpload) => void;
type Item = { clientKey: string; photo: PickedPhoto; prepared: PreparedPhoto };

// 가공 파일을 presign 주소로 저장소에 PUT. 백그라운드 세션이라 앱이 멈춰도 OS가 끝까지 보내고, 결과는 앱이 깨어 있을 때 받음
// 사용자 쿠키는 보내지 않고 서버가 서명한 헤더만 그대로 씀
const putToStorage = async (url: string, headers: Record<string, string>, uri: string) => {
  try {
    const result = await LegacyFileSystem.uploadAsync(url, uri, {
      httpMethod: 'PUT',
      uploadType: LegacyFileSystem.FileSystemUploadType.BINARY_CONTENT,
      headers,
      sessionType: LegacyFileSystem.FileSystemSessionType.BACKGROUND,
    });
    return isOkStatus(result.status);
  } catch {
    return false;
  }
};

// 웹에 알림. 계약 검증에 실패해도(썸네일 등) 업로드 흐름은 계속함
const safePost = (post: Post, event: PickedPhotoUpload) => {
  try {
    post(event);
    return true;
  } catch {
    return false;
  }
};

// 사진 한 장 가공 → 준비 알림. 읽지 못하면 끝 이벤트를 보내고 없음
const prepareOne = async (
  photo: PickedPhoto,
  uploadBatchId: string,
  end: (_event: PickedPhotoUpload, _ok: boolean) => void,
  post: Post,
): Promise<PreparedPhoto | undefined> => {
  let prepared: PreparedPhoto;
  try {
    prepared = await preparePickedPhoto(photo.id);
  } catch {
    end({ type: 'failed', uploadBatchId, id: photo.id, reason: 'unreadable' }, false);
    return undefined;
  }
  const thumb = await photoThumbnail(prepared.uri, prepared.width, prepared.height);
  try {
    if (thumb) uploadActivity.setThumbnail(thumb.uri);
    // 상한을 넘는 썸네일은 빼고 알림(상태 줄은 썸네일 없이 진행)
    const thumbnail =
      thumb && thumb.dataUrl.length <= MAX_UPLOAD_THUMBNAIL_DATA_URL ? thumb.dataUrl : undefined;
    if (
      !safePost(post, {
        type: 'prepared',
        uploadBatchId,
        id: photo.id,
        ...(thumbnail ? { thumbnail } : {}),
      })
    ) {
      safePost(post, { type: 'prepared', uploadBatchId, id: photo.id });
    }
  } finally {
    thumb?.release();
  }
  return prepared;
};

const runBatch = async (
  bunchId: string,
  uploadBatchId: string,
  photos: readonly PickedPhoto[],
  module: UploadSessionModule,
  post: Post,
) => {
  // 앱을 떠난 직후에도 가공·presign·전송 넣기를 잠시 이어 감(시스템이 정한 시간 안)
  const task = module.beginBackgroundTask();
  uploadActivity.add(photos.length);
  const sends: Promise<void>[] = [];
  // 끝(stored·uploaded·failed)을 알린 사진. Live Activity는 저장소 전송이 끝난 사진을 성공으로 셈
  const ended = new Set<string>();
  const end = (event: PickedPhotoUpload, ok: boolean) => {
    if (ended.has(event.id)) return;
    ended.add(event.id);
    safePost(post, event);
    uploadActivity.settle(ok);
  };
  const failed = (id: string) =>
    end({ type: 'failed', uploadBatchId, id, reason: 'network' }, false);
  const url = toAppWebUrl(presignPath(bunchId));

  const request = (items: readonly Item[]) =>
    module.postJson(url, presignBody(uploadBatchId, items), USER_AGENT);

  // 모으는 사이 놓아 준 사진(로그아웃 등)은 빼고 실패로 끝냄(다음 계정의 쿠키로 presign하지 않게)
  const held = (items: readonly Item[]) =>
    items.filter((item) => {
      try {
        getPickedPhoto(item.photo.id);
        return true;
      } catch {
        failed(item.photo.id);
        return false;
      }
    });

  // 모인 사진의 저장소 주소를 한 번에 받고 PUT을 넣음
  const presignAndSend = async (all: readonly Item[]): Promise<void> => {
    let items = held(all);
    if (items.length === 0) return;
    let response: { status: number; body: string };
    try {
      // 연결 실패는 한 번만 다시(앱을 떠나는 순간 끊긴 요청 등). 다시 보내기 전에도 놓아 준 사진을 뺌
      response = await request(items).catch(() => {
        items = held(items);
        if (items.length === 0) throw new Error('보낼 사진이 없어요.');
        return request(items);
      });
    } catch {
      items.forEach((item) => failed(item.photo.id));
      return;
    }
    // 한 항목의 형식 오류로 묶음 전체가 거절되면(400) 사진마다 다시 보내 그 사진만 실패
    if (response.status === 400 && items.length > 1) {
      await Promise.all(items.map((item) => presignAndSend([item])));
      return;
    }
    if (!isOkStatus(response.status)) {
      // 서버 응답 그대로(웹이 envelope·오류 코드로 결과를 정함, 만료 401은 다시 시도)
      const body = clampBody(response.body, MAX_UPLOAD_RESPONSE_BODY);
      items.forEach((item) =>
        end(
          { type: 'uploaded', uploadBatchId, id: item.photo.id, status: response.status, body },
          false,
        ),
      );
      return;
    }
    const results = parsePresignResults(response.body);
    for (const item of items) {
      const result = results?.find((found) => found.clientKey === item.clientKey);
      if (!result) {
        failed(item.photo.id);
        continue;
      }
      // 처리 중인데 업로드 id가 없으면 웹이 확인할 수 없어 다시 시도 대상으로(다시 보내면 서버가 같은 해시로 판별)
      if (result.status === 'PROCESSING' && !result.uploadId) {
        failed(item.photo.id);
        continue;
      }
      if (result.status !== 'PRESIGNED') {
        // 이미 있는 사진(READY)·처리 중·실패: 보낼 것 없이 웹에 넘김
        end(
          { type: 'stored', uploadBatchId, id: item.photo.id, upload: storedUpload(result) },
          result.status !== 'FAILED',
        );
        continue;
      }
      if (!isStorageUrl(result.presignedUrl) || !result.uploadId) {
        failed(item.photo.id);
        continue;
      }
      sends.push(
        putToStorage(result.presignedUrl, result.headers ?? {}, item.prepared.uri).then((ok) =>
          ok
            ? end(
                { type: 'stored', uploadBatchId, id: item.photo.id, upload: storedUpload(result) },
                true,
              )
            : failed(item.photo.id),
        ),
      );
    }
  };

  // 한 장씩 가공하고 PRESIGN_CHUNK장이 모이면 주소를 받아 전송에 넣음(50장을 한꺼번에 메모리에 올리지 않음)
  // 앱이 활성이 아니면(떠남) 모으지 않고 바로 보냄. 시스템이 준 시간 안에 OS 전송 큐에 넣어야 앱이 멈춰도 이어짐
  let chunk: Item[] = [];
  const flush = () => {
    if (chunk.length === 0) return;
    const items = chunk;
    chunk = [];
    sends.push(presignAndSend(items));
  };
  const appState = AppState.addEventListener('change', (state) => {
    if (state !== 'active') flush();
  });
  try {
    for (const photo of photos) {
      const prepared = await prepareOne(photo, uploadBatchId, end, post);
      if (prepared) chunk.push({ clientKey: photo.id, photo, prepared });
      if (chunk.length >= PRESIGN_CHUNK || AppState.currentState !== 'active') flush();
    }
    flush();
  } catch {
    // 예상하지 못한 실패: 아래에서 넣은 전송을 기다린 뒤 끝나지 않은 사진을 실패로 끝냄
  }
  try {
    // 보내는 중에 새 PUT이 더해지므로 더 늘지 않을 때까지 기다림
    for (let settled = 0; settled < sends.length;) {
      const count = sends.length;
      await Promise.allSettled(sends);
      settled = count;
    }
    // 끝을 알리지 않은 사진이 남으면 연결 실패로 끝냄(웹 묶음·Live Activity가 반드시 끝나게, 정상 경로에서는 없음)
    photos.forEach((photo) => failed(photo.id));
  } finally {
    appState.remove();
    module.endBackgroundTask(task);
  }
};

/**
 * 고른 사진 묶음을 쉘이 가공해 저장소에 백그라운드 전송으로 올림(iOS, #660·#798). 넣기 시작하면 바로 돌려줌
 * 묶음 presign으로 주소를 받아 저장소에 PUT하고, complete·처리 확인은 웹이 맡음(웹이 멈춰 있으면 서버가 자동 확정)
 * 결과는 `post`(모든 WebView에 `pickedPhotoUpload`)로 사진별로 알리고, 진행은 Live Activity로 보임(저장소 전송 완료 기준)
 * 안드로이드·모듈이 없는 빌드는 `unsupported`라 웹이 지금처럼 직접 올림
 */
export function startPickedPhotoUpload(
  params: unknown,
  post: Post,
): { status: 'started' | 'unsupported' } {
  if (Platform.OS !== 'ios' || !UploadSession) return { status: 'unsupported' };
  const { bunchId, uploadBatchId, photos } = uploadPickedPhotosParamsSchema.parse(params);
  void runBatch(bunchId, uploadBatchId, photos, UploadSession, post);
  return { status: 'started' };
}
