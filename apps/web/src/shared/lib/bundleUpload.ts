import { z } from 'zod';
import { createListeners } from './listeners';

/**
 * 번들 업로드(발행) 상태(#791). 공개 범위 화면이 요청을 보내고 바로 피드로 떠나면 피드 위 상태 줄이 진행·완료를 보임
 * iOS 쉘은 탭마다 WebView가 따로라 보낸 화면(번치 탭)과 보는 화면(피드 탭)이 다른 문서여서, 탭 WebView들이 같이 쓰는 localStorage에 둠
 */
const bundleUploadSchema = z.object({
  /** 시작 시각(ms). 줄 구분과 멈춘 업로드 판단에 씀 */
  id: z.number(),
  bunchName: z.string(),
  thumbnailUrl: z.string().optional(),
  phase: z.enum(['uploading', 'complete', 'failed']),
  /** 실패 안내 문구 */
  message: z.string().optional(),
});
export type BundleUpload = z.infer<typeof bundleUploadSchema>;

const STORAGE_KEY = 'bunch:bundle-upload';
// 요청 시간 상한(10초)과 재시도를 넉넉히 넘기면 보낸 화면이 사라진 것으로 봄(새로고침·앱 종료로 응답을 받을 곳이 없음)
const STALE_UPLOADING_MS = 60_000;
// 완료·실패를 보일 피드가 이 시간 안에 보이지 않으면 버림(한참 뒤 피드에서 지난 결과가 뜨지 않게)
const STALE_RESULT_MS = 10 * 60_000;

// 피드가 보인 완료 줄. 이 문서 안에만 두어 다른 탭에 다녀와도 남고, 앱을 다시 열거나 당겨서 새로고침하면 사라짐
let held: BundleUpload | undefined;

const listeners = createListeners();
// localStorage를 못 쓰는 환경(사생활 보호 모드 등)이나 쓰기 실패(용량 부족) 뒤에는 이 문서 안에서만 씀
let memory: string | null = null;
// 읽기는 되는데 쓰기만 실패하면 저장소의 옛 값이 아니라 이 문서의 값을 읽음
let writeFailed = false;
let cached: { raw: string | null; value: BundleUpload | undefined } = {
  raw: null,
  value: undefined,
};

const readRaw = () => {
  if (writeFailed) return memory;
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return memory;
  }
};

const writeRaw = (value: BundleUpload | undefined) => {
  const raw = value === undefined ? null : JSON.stringify(value);
  memory = raw;
  try {
    if (raw === null) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, raw);
    writeFailed = false;
  } catch {
    // 저장하지 못하면 이 문서 안에서만 보임
    writeFailed = true;
  }
  listeners.emit();
};

const parse = (raw: string | null) => {
  if (raw === null) return undefined;
  try {
    const parsed = bundleUploadSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
};

const expired = (upload: BundleUpload, now: number) =>
  now - upload.id > (upload.phase === 'uploading' ? STALE_UPLOADING_MS : STALE_RESULT_MS);

const read = () => {
  const raw = readRaw();
  // 같은 값이면 같은 객체를 돌려줌(useSyncExternalStore 계약)
  if (raw !== cached.raw) cached = { raw, value: parse(raw) };
  const value = cached.value;
  return value && !expired(value, Date.now()) ? value : undefined;
};

// 표시 만료와 무관하게 같은 업로드면 받음(발행 응답 뒤 홈 재요청이 오프라인으로 1분 넘게 멈춰도 완료를 잃지 않게)
const update = (id: number, change: (_upload: BundleUpload) => BundleUpload | undefined) => {
  read();
  const current = cached.value;
  if (current?.id !== id) return;
  writeRaw(change(current));
};

let lastId = 0;

export const bundleUploadStore = {
  /** 저장소의 진행·결과, 없으면 이 문서가 붙잡은 완료 줄. 다른 업로드가 보이면 붙잡은 줄은 버림(새 업로드가 실패해 지워져도 앞 완료 줄이 다시 나오지 않게) */
  getSnapshot: () => {
    const current = read();
    // 만료로 숨긴 값도 새 업로드면 버림(아무도 보기 전에 만료돼도 앞 줄이 되살아나지 않게)
    if (held && cached.value && cached.value.id !== held.id) held = undefined;
    return current ?? held;
  },
  /** 서버 렌더에는 올리는 중인 번들이 없음 */
  getServerSnapshot: (): BundleUpload | undefined => undefined,
  /** 이 문서의 변경과 다른 문서(다른 탭 WebView·브라우저 탭)의 저장소 변경을 함께 구독 */
  subscribe: (listener: () => void) => {
    const unsubscribe = listeners.subscribe(listener);
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY || event.key === null) listener();
    };
    window.addEventListener('storage', onStorage);
    return () => {
      unsubscribe();
      window.removeEventListener('storage', onStorage);
    };
  },
  /** 다른 문서가 바꾼 값·만료를 다시 읽게 알림(WKWebView 사이에는 storage 이벤트가 오지 않을 수 있어 보는 쪽이 부름) */
  refresh: () => listeners.emit(),
  /** 발행 요청을 보냄. 한 번에 한 줄만 두고 새로 보내면 앞 줄을 바꿈. 돌려준 id로 결과를 알림 */
  start: ({
    bunchName,
    thumbnailUrl,
  }: {
    bunchName: string;
    thumbnailUrl?: string | undefined;
  }) => {
    // 같은 밀리초에 두 번 시작해도 다른 줄로 보이게 함
    const id = Math.max(Date.now(), lastId + 1);
    lastId = id;
    writeRaw({ id, bunchName, phase: 'uploading', ...(thumbnailUrl ? { thumbnailUrl } : {}) });
    return id;
  },
  /** 발행 결과. 실패면 안내 문구를 담아 피드가 토스트로 알림 */
  finish: (id: number, result: { message?: string | undefined } = {}) =>
    update(id, (upload) =>
      result.message === undefined
        ? { ...upload, phase: 'complete' }
        : { ...upload, phase: 'failed', message: result.message },
    ),
  /** 피드가 완료 줄을 보임. 저장소에서 꺼내 이 문서에만 남김(처음 꺼냈을 때만 true) */
  hold: (id: number) => {
    const current = read();
    if (current?.id !== id || current.phase !== 'complete') return false;
    held = current;
    writeRaw(undefined);
    return true;
  },
  /** 줄을 지움(실패 안내를 띄움) */
  clear: (id: number) => update(id, () => undefined),
  /** 붙잡은 완료 줄을 내려놓음(당겨서 새로고침) */
  release: () => {
    if (held === undefined) return;
    held = undefined;
    listeners.emit();
  },
  /** 회원이 바뀔 때(clearPersistedQueryStorage)와 테스트 사이에 비움 */
  reset: () => {
    lastId = 0;
    held = undefined;
    writeFailed = false;
    writeRaw(undefined);
  },
};
