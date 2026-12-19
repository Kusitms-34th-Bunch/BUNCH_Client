import { pickedPhotoUploadSchema, type PickedPhoto, type PickedPhotoUpload } from '@app/bridge';
import { appBridge, photoUploadBridge } from '@/shared/bridge/client';
import { dataUrlToBlob } from '@/shared/lib/image/dataUrl';
import { parseUploadResponse } from '../api/photoUpload';
import { createUploadFinisher } from './presignedUpload';
import { uploadFailure, uploadSuccess, type RetryTarget, type UploadResult } from './uploadItem';
import { uploadStatusStore } from './uploadStatus';

/** 쉘이 사진을 백그라운드로 올려 줄 수 있는지(iOS 새 쉘, #660). 아니면 지금처럼 웹이 한 장씩 받아 올림 */
export const canUploadInShell = () =>
  photoUploadBridge.isNativeMethodAvailable('uploadPickedPhotos');

type ShellUploadInput = {
  bunchId: string;
  uploadBatchId: string;
  photos: readonly PickedPhoto[];
  /** 쉘이 사진을 가공해 전송에 넣음(상태 줄 썸네일, 만들지 못하면 null) */
  onPrepared?: ((_photo: PickedPhoto, _thumbnail: Blob | null) => void) | undefined;
  /** 사진 하나의 결과 */
  onResult?: ((_photo: PickedPhoto, _result: UploadResult) => void) | undefined;
  /** 쉘이 전송을 맡음(지원하지 않으면 부르지 않음) */
  onStarted?: (() => void) | undefined;
};

// 쉘이 알린 사진 하나의 끝을 결과로(응답 해석은 직접 올릴 때와 같은 규칙)
const toResult = (event: PickedPhotoUpload, photo: PickedPhoto): UploadResult | null => {
  const retry = { kind: 'shell', photo } as const;
  if (event.type === 'failed') {
    // 연결이 끊긴 것은 다시 시도 대상, 사진을 읽지 못한 것은 다시 보내도 같아 「올리지 못한 사진」으로만 셈
    return event.reason === 'network'
      ? { outcome: 'failed-retryable', retry }
      : { outcome: 'failed' };
  }
  if (event.type !== 'uploaded') return null;
  // 쉘 전송은 토큰 재발급을 하지 못하므로 만료(401)는 다시 시도 대상(다시 시도 전에 웹이 세션을 확인함)
  if (event.status === 401) return { outcome: 'failed-retryable', retry };
  try {
    return uploadSuccess(parseUploadResponse(event.status, event.body));
  } catch (error) {
    // 2xx인데 본문이 빈 것만 추가로 셈(앱이 멈춘 사이 백그라운드 전송으로 끝난 경우, id만 모름·목록은 다시 받음)
    // 본문이 있는데 형식이 틀린 것은 계약 위반이라 그대로 실패
    const ok = event.status >= 200 && event.status < 300;
    if (ok && event.body.trim() === '') return { outcome: 'added', photoId: undefined };
    return uploadFailure(error, retry);
  }
};

const thumbnailOf = (event: PickedPhotoUpload) => {
  if (event.type !== 'prepared' || !event.thumbnail) return null;
  try {
    return dataUrlToBlob(event.thumbnail);
  } catch {
    return null;
  }
};

/** 다시 시도 대상 중 쉘이 들고 있는 사진(가공 파일)을 놓아 줌. 다시 보내지 않을 때 */
export const releaseShellPhotos = (targets: readonly RetryTarget[]) => {
  const ids = targets.flatMap((target) => (target.kind === 'shell' ? [target.photo.id] : []));
  if (ids.length > 0) void photoUploadBridge.releasePickedPhotos(ids).catch(() => undefined);
};

/** 화면이 보이는 동안 쉘 이벤트가 이만큼 끊기면 남은 사진을 다시 시도 대상으로 끝냄(직접 올릴 때 한 장 제한 시간 60초의 두 배) */
export const SHELL_IDLE_MS = 120_000;

// 이벤트가 끊긴 시간을 화면이 보이는 동안만 셈(앱이 멈춰 있던 시간은 빼고, 돌아오면 밀린 이벤트를 먼저 받음)
const watchIdle = (onIdle: () => void) => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const restart = () => {
    clearTimeout(timer);
    if (document.visibilityState === 'visible') timer = setTimeout(onIdle, SHELL_IDLE_MS);
  };
  document.addEventListener('visibilitychange', restart);
  restart();
  return {
    restart,
    stop: () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', restart);
    },
  };
};

/**
 * 고른 사진 묶음을 쉘의 백그라운드 전송으로 올리고 사진별 결과를 고른 순서대로 돌려줌(#660)
 * 앱을 떠나 웹이 멈춰도 쉘이 넣은 전송은 끝까지 가고, 돌아오면 밀린 결과가 한꺼번에 도착함
 * 쉘이 맡기 전에 지원하지 않거나 거절하면 null(부르는 쪽이 지금처럼 직접 올림). 맡은 뒤에는 늘 사진별 결과로 끝남
 * 이벤트가 끊기면(쉘 종료·WebView 다시 불러오기) 남은 사진은 다시 시도 대상(같은 파일·묶음 ID라 서버가 중복을 가림)
 */
export const uploadInShell = async ({
  bunchId,
  uploadBatchId,
  photos,
  onPrepared,
  onResult,
  onStarted,
}: ShellUploadInput): Promise<UploadResult[] | null> => {
  const pending = new Map(photos.map((photo) => [photo.id, photo]));
  // 묶음 presign 쉘(#798)이 저장소 전송까지 마친 사진의 complete·처리 확인(같은 순간의 요청은 한 번으로)
  const finish = createUploadFinisher(bunchId);
  const results = new Map<string, UploadResult>();
  let finishAll = () => {};
  const done = new Promise<void>((resolve) => {
    finishAll = resolve;
  });
  // 화면 쪽 기록이 실패해도 결과 모으기는 계속함(끝나지 않는 업로드가 되지 않게)
  const safely = (run: () => void) => {
    try {
      run();
    } catch {
      // 상태 줄 등 표시만 빠짐
    }
  };
  const settle = (photo: PickedPhoto, result: UploadResult) => {
    pending.delete(photo.id);
    results.set(photo.id, result);
    safely(() => onResult?.(photo, result));
    if (pending.size === 0) finishAll();
  };
  const idle = watchIdle(() => {
    for (const photo of [...pending.values()]) {
      settle(photo, { outcome: 'failed-retryable', retry: { kind: 'shell', photo } });
    }
  });
  const unsubscribe = appBridge.addEventListener('pickedPhotoUpload', (raw) => {
    const parsed = pickedPhotoUploadSchema.safeParse(raw);
    if (!parsed.success || parsed.data.uploadBatchId !== uploadBatchId) return;
    const event = parsed.data;
    const photo = pending.get(event.id);
    if (!photo) return;
    idle.restart();
    if (event.type === 'prepared') {
      safely(() => onPrepared?.(photo, thumbnailOf(event)));
      return;
    }
    if (event.type === 'stored') {
      // 마무리하는 동안 같은 사진의 이벤트가 또 와도 결과는 먼저 정해진 것 하나(settle은 pending에 있을 때만)
      const retry = { kind: 'shell', photo } as const;
      void finish(event.upload).then(
        (done) => pending.has(photo.id) && settle(photo, uploadSuccess(done)),
        (error: unknown) => pending.has(photo.id) && settle(photo, uploadFailure(error, retry)),
      );
      return;
    }
    const result = toResult(event, photo);
    if (result) settle(photo, result);
  });
  try {
    // 맡았다는 응답과 사진 결과를 따로 기다림: 응답이 오지 않아도(bridge 시간 제한 없음) 결과가 다 정해지면 끝냄
    const handoff = photoUploadBridge
      .uploadPickedPhotos({ bunchId, uploadBatchId, photos: [...photos] })
      .then(
        ({ status }) => status,
        // 쉘이 맡기 전 거절(계약 검증 실패 등)
        () => 'rejected' as const,
      );
    const first = await Promise.race([handoff, done.then(() => 'settled' as const)]);
    // 맡기 전 거절·지원 안 함만 직접 올리는 경로로. 결과가 먼저 정해졌으면(이벤트 도착·끊김) 웹이 다시 올리지 않음(중복 방지)
    if (first === 'rejected' || first === 'unsupported') return null;
    if (first === 'started') safely(() => onStarted?.());
    await done;
    return photos.map(
      (photo) =>
        results.get(photo.id) ?? { outcome: 'failed-retryable', retry: { kind: 'shell', photo } },
    );
  } finally {
    idle.stop();
    unsubscribe();
  }
};

type ShellBatch = {
  targetBunchId: string;
  uploadBatchId: string;
  /** 진행을 기록할 상태 줄의 번치(기록하지 않으면 없음) */
  statusBunchId: string | undefined;
  photos: readonly PickedPhoto[];
  /** 「다시 시도」 묶음(받기 단계가 없어 결과 때 한 칸을 다 채움, 이미 있다고 나오면 방금 올라간 것으로 셈) */
  retried: boolean;
  /** 새로 들어간 사진이 있을 때(목록 갱신 예약) */
  onAdded: () => void;
};

/**
 * 쉘 백그라운드 전송으로 한 묶음을 올리며 상태 줄을 직접 올릴 때와 같게 기록(받음 한 칸·결과 한 칸)하고 결과를 고른 순서대로 돌려줌
 * 끝나면 다시 시도할 일이 없는 사진은 쉘이 놓아 주게 함(다시 시도 대상은 쉘이 가공 파일을 들고 있음). 쉘이 지원하지 않으면 null
 */
export const runShellUploadBatch = async ({
  targetBunchId,
  uploadBatchId,
  statusBunchId,
  photos,
  retried,
  onAdded,
}: ShellBatch): Promise<UploadResult[] | null> => {
  let begun = false;
  // 쉘이 맡았다는 응답과 첫 이벤트 중 먼저 온 쪽에서 시작(전달 순서가 보장되지 않음)
  const begin = () => {
    if (begun || statusBunchId === undefined) return;
    begun = true;
    uploadStatusStore.begin(statusBunchId, photos.length);
  };
  const read = new Set<string>();
  let results: UploadResult[] | null = null;
  try {
    results = await uploadInShell({
      bunchId: targetBunchId,
      uploadBatchId,
      photos,
      onStarted: begin,
      onPrepared: (photo, thumbnail) => {
        begin();
        if (statusBunchId === undefined || !thumbnail) return;
        if (retried) {
          uploadStatusStore.setThumbnail(statusBunchId, thumbnail);
          return;
        }
        uploadStatusStore.markRead(statusBunchId, thumbnail);
        read.add(photo.id);
      },
      onResult: (photo, result) => {
        begin();
        if (result.outcome === 'added') onAdded();
        if (statusBunchId === undefined) return;
        const outcome = retried && result.outcome === 'skipped' ? 'added' : result.outcome;
        uploadStatusStore.advance(statusBunchId, outcome, read.has(photo.id));
      },
    });
    if (!results) return null;
    // 다시 시도 대상은 응답이 끊겨 서버 저장 여부를 몰랐던 사진이라, 이미 있다고 나오면 방금 올라간 것으로 셈
    return retried
      ? results.map((result) =>
          result.outcome === 'skipped' ? { ...result, outcome: 'added' as const } : result,
        )
      : results;
  } finally {
    if (begun && statusBunchId !== undefined) uploadStatusStore.end(statusBunchId);
    if (results) {
      const settled = photos.filter(
        (_photo, index) => results?.[index]?.outcome !== 'failed-retryable',
      );
      if (settled.length > 0) {
        void photoUploadBridge
          .releasePickedPhotos(settled.map((photo) => photo.id))
          .catch(() => undefined);
      }
    }
  }
};
