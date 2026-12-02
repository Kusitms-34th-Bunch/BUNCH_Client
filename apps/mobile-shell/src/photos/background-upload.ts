import {
  MAX_UPLOAD_RESPONSE_BODY,
  MAX_UPLOAD_THUMBNAIL_DATA_URL,
  uploadPickedPhotosParamsSchema,
  type PickedPhoto,
  type PickedPhotoUpload,
} from '@app/bridge';
import { requireOptionalNativeModule } from 'expo';
import { Paths } from 'expo-file-system';
import * as LegacyFileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';
import type { PreparedPhoto } from './picked-photos';
import { toAppWebUrl } from '../web-view/app-web-url';
import { shellUserAgentName } from '../web-view/user-agent';
import { deleteCacheFiles } from './cache-cleanup';
import { photoThumbnail, preparePickedPhoto } from './gallery-upload';
import { uploadActivity } from './upload-activity';
import { clampBody, isOkStatus, uploadFields, uploadPath } from './upload-batch';

type UploadSessionModule = {
  authCookieHeader(url: string): Promise<string | null>;
  beginBackgroundTask(): number;
  endBackgroundTask(id: number): void;
};
const UploadSession = requireOptionalNativeModule<UploadSessionModule>('UploadSession');

// WebView와 같은 테스터 표시(BFF가 쿠키 이름·백엔드를 고르는 기준, #581)
const STAGING_MARK = shellUserAgentName(process.env.EXPO_PUBLIC_API_ENV);
const USER_AGENT = STAGING_MARK ? `Bunch ${STAGING_MARK}` : 'Bunch';

type Post = (event: PickedPhotoUpload) => void;

// Expo가 multipart 본문을 만들어 두는 임시 파일(캐시 `uploads/<보낸 파일 이름>`). 전송이 끝나면 지움(사진마다 수 MB)
const multipartTempUri = (fileUri: string) =>
  `${Paths.cache.uri.replace(/\/$/, '')}/uploads/${fileUri.split('/').pop() ?? ''}`;

// 사진 한 장을 백그라운드 세션으로 보내고 결과를 돌려줌. OS가 맡은 전송이라 앱이 멈춰도 끝까지 가고, 응답은 앱이 깨어 있을 때 받음
const send = async (
  url: string,
  photo: PickedPhoto,
  prepared: PreparedPhoto,
  uploadBatchId: string,
  module: UploadSessionModule,
): Promise<PickedPhotoUpload> => {
  try {
    // 사진마다 다시 읽음(앞 사진을 보내는 동안 웹이 토큰을 재발급했을 수 있음). 쉘 JS에는 남기지 않음
    const cookie = await module.authCookieHeader(url);
    const result = await LegacyFileSystem.uploadAsync(url, prepared.uri, {
      httpMethod: 'POST',
      uploadType: LegacyFileSystem.FileSystemUploadType.MULTIPART,
      fieldName: 'photo',
      mimeType: 'image/jpeg',
      parameters: uploadFields(photo, uploadBatchId, prepared.originalFileHash),
      headers: {
        Accept: 'application/json',
        'User-Agent': USER_AGENT,
        ...(cookie ? { Cookie: cookie } : {}),
      },
      sessionType: LegacyFileSystem.FileSystemSessionType.BACKGROUND,
    });
    return {
      type: 'uploaded',
      uploadBatchId,
      id: photo.id,
      status: result.status,
      // UTF-8이 아닌 본문은 Expo가 null로 줌(웹이 형식 오류로 봄)
      body: clampBody(result.body ?? '', MAX_UPLOAD_RESPONSE_BODY),
    };
  } catch {
    return { type: 'failed', uploadBatchId, id: photo.id, reason: 'network' };
  } finally {
    await deleteCacheFiles([multipartTempUri(prepared.uri)]);
  }
};

// 같은 사진(가공 파일)의 전송이 이미 진행 중이면 그 결과를 함께 기다림
// Expo가 multipart 임시 파일을 보낸 파일 이름으로 만들어, 동시에 두 번 보내면 서로의 임시 파일을 덮거나 지움(다시 시도를 두 번 누름 등)
const inFlight = new Map<string, Promise<PickedPhotoUpload>>();
const sendOnce = (
  url: string,
  photo: PickedPhoto,
  prepared: PreparedPhoto,
  uploadBatchId: string,
  module: UploadSessionModule,
) => {
  const running = inFlight.get(prepared.uri);
  if (running) return running;
  const sending = send(url, photo, prepared, uploadBatchId, module).finally(() =>
    inFlight.delete(prepared.uri),
  );
  inFlight.set(prepared.uri, sending);
  return sending;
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

// 사진 한 장: 가공 → 준비 알림 → 전송. 어떤 단계에서 실패해도 끝 이벤트(uploaded·failed)를 꼭 한 번 보냄(웹 묶음이 끝나게)
const uploadOne = async (
  url: string,
  photo: PickedPhoto,
  uploadBatchId: string,
  module: UploadSessionModule,
  post: Post,
  enqueue: (_sending: Promise<void>) => void,
) => {
  let prepared: PreparedPhoto;
  try {
    prepared = await preparePickedPhoto(photo.id);
  } catch {
    safePost(post, { type: 'failed', uploadBatchId, id: photo.id, reason: 'unreadable' });
    uploadActivity.settle(false);
    return;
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
  enqueue(
    sendOnce(url, photo, prepared, uploadBatchId, module).then((event) => {
      safePost(post, event);
      uploadActivity.settle(event.type === 'uploaded' && isOkStatus(event.status));
    }),
  );
};

const runBatch = async (
  bunchId: string,
  uploadBatchId: string,
  photos: readonly PickedPhoto[],
  module: UploadSessionModule,
  post: Post,
) => {
  // 앱을 떠난 직후에도 가공·전송 넣기를 잠시 이어 감(시스템이 정한 시간 안)
  const task = module.beginBackgroundTask();
  uploadActivity.add(photos.length);
  const sends: Promise<void>[] = [];
  // 끝(uploaded·failed)을 알린 사진
  const ended = new Set<string>();
  const tracked: Post = (event) => {
    if (event.type !== 'prepared') ended.add(event.id);
    post(event);
  };
  try {
    const url = toAppWebUrl(uploadPath(bunchId));
    // 한 장씩 가공해 바로 전송에 넣음(50장을 한꺼번에 메모리에 올리지 않음)
    for (const photo of photos) {
      await uploadOne(url, photo, uploadBatchId, module, tracked, (sending) => sends.push(sending));
    }
    await Promise.allSettled(sends);
  } catch {
    // 예상하지 못한 실패: 넣은 전송은 끝까지 기다리고, 아직 끝을 알리지 않은 사진은 연결 실패로 끝냄(웹 묶음·Live Activity가 끝나게)
    await Promise.allSettled(sends);
    for (const photo of photos) {
      if (ended.has(photo.id)) continue;
      safePost(tracked, { type: 'failed', uploadBatchId, id: photo.id, reason: 'network' });
      uploadActivity.settle(false);
    }
  } finally {
    module.endBackgroundTask(task);
  }
};

/**
 * 고른 사진 묶음을 쉘이 가공해 백그라운드 전송으로 사진함에 올림(iOS, #660). 넣기 시작하면 바로 돌려줌
 * 결과는 `post`(모든 WebView에 `pickedPhotoUpload`)로 사진별로 알리고, 진행은 Live Activity로 보임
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
