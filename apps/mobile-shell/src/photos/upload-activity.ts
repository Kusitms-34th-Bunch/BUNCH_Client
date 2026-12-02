import { requireOptionalNativeModule } from 'expo';
import { File } from 'expo-file-system';
import type { LiveActivity, LiveActivityFactory } from 'expo-widgets';
import { Platform } from 'react-native';
import type { UploadActivityProps } from './upload-activity-layout';
import { APP_MARK_PNG_BASE64 } from './upload-activity-mark';
import {
  addPhotos,
  EMPTY_PROGRESS,
  isFinished,
  settlePhoto,
  type UploadProgress,
} from './upload-batch';
import { UPLOAD_ACTIVITY_URL } from './upload-activity-link';

// 갱신이 이만큼 끊기면(앱이 완전히 멈춤) 시스템이 오래된 내용으로 보고 레이아웃이 「앱으로 돌아오면…」으로 바꿈
const STALE_AFTER_MS = 20_000;
// 앱이 살아 있는 동안 진행이 없어도 이 간격으로 다시 알려 오래된 것으로 잘못 보이지 않게(큰 사진·느린 망)
const HEARTBEAT_MS = 10_000;
// 끝난 뒤 남겨 두는 시간: 모두 올리면 잠깐(Figma 「몇 초 보인 뒤 사라짐」), 실패가 있으면 다시 시도 안내를 읽을 수 있게 길게
const DISMISS_AFTER_MS = 4_000;
const DISMISS_FAILED_AFTER_MS = 30_000;

let progress: UploadProgress = EMPTY_PROGRESS;
let activity: LiveActivity<UploadActivityProps> | null = null;
let thumbnail: string | undefined;
// 시작이 실패하면(사용자가 실시간 현황을 끔 등) 이번 업로드 동안 다시 시도하지 않음
let unavailable = false;
let heartbeat: ReturnType<typeof setInterval> | undefined;
type Widgets = {
  factory: LiveActivityFactory<UploadActivityProps>;
  after: typeof import('expo-widgets').after;
  widgetsDirectory: string | null;
};
let widgets: Widgets | null | undefined;

// iOS·위젯 모듈이 있을 때만 불러옴(안드로이드는 Live Activity 클래스가 없고, 개발 빌드는 `--no-live-activity`로 모듈을 뺌)
// 모듈 확인이 먼저: 불러오다 던진 오류는 Metro가 try로 넘기지 않고 fatal로 보고함
const getWidgets = () => {
  if (widgets !== undefined) return widgets;
  widgets = null;
  if (Platform.OS !== 'ios' || !requireOptionalNativeModule('ExpoWidgets')) return widgets;
  try {
    /* eslint-disable @typescript-eslint/no-require-imports -- iOS·위젯 모듈이 있을 때만 */
    const { after, widgetsDirectory } = require('expo-widgets') as typeof import('expo-widgets');
    const layout = require('./upload-activity-layout') as typeof import('./upload-activity-layout');
    /* eslint-enable @typescript-eslint/no-require-imports */
    widgets = { factory: layout.default, after, widgetsDirectory: widgetsDirectory || null };
  } catch {
    widgets = null;
  }
  return widgets;
};

/**
 * 앞 실행이 남긴 사진함 업로드 Live Activity를 끝냄(업로드 중에 앱이 종료되면 「앱으로 돌아오면…」이 남음)
 * 쉘이 시작할 때 한 번 부름. 이 실행의 업로드는 아직 없어 모두 끝내도 됨
 */
export function endLeftoverUploadActivities() {
  try {
    for (const left of getWidgets()?.factory.getInstances() ?? []) {
      void left.end('immediate').catch(() => {});
    }
  } catch {
    // 다음 업로드는 새 Live Activity로 시작함
  }
}

// 위젯 폴더에 실행마다 한 번 써 두는 앱 표시(위젯은 앱 자원을 못 읽음). 덮어써 깨진 파일·바뀐 아이콘이 남지 않게, 쓰지 못하면 표시 없이
let appMark: string | null | undefined;
const getAppMark = () => {
  if (appMark !== undefined) return appMark;
  appMark = null;
  const directory = getWidgets()?.widgetsDirectory;
  if (!directory) return appMark;
  try {
    const file = new File(`${directory.replace(/\/$/, '')}/app-mark.png`);
    file.writeSync(APP_MARK_PNG_BASE64, { encoding: 'base64' });
    appMark = file.uri;
  } catch {
    appMark = null;
  }
  return appMark;
};

const props = (): UploadActivityProps => {
  const mark = getAppMark();
  return {
    total: progress.total,
    settled: progress.settled,
    failed: progress.failed,
    finished: isFinished(progress),
    ...(thumbnail ? { thumbnail } : {}),
    ...(mark ? { appMark: mark } : {}),
  };
};

const staleDate = () => new Date(Date.now() + STALE_AFTER_MS);

// 위젯 폴더(App Group)에 둔 썸네일을 지움(끝난 뒤 사진 축소본이 남지 않게)
const deleteFile = (uri: string) => {
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // 남아도 다음 실행의 정리 대상 아님(작은 축소본)
  }
};

const reset = () => {
  clearInterval(heartbeat);
  heartbeat = undefined;
  progress = EMPTY_PROGRESS;
  activity = null;
  thumbnail = undefined;
  unavailable = false;
};

// 실패해도 업로드는 계속함(Live Activity는 보조 표시)
const render = () => {
  try {
    // 끝남 처리는 시작에 실패했어도 함(진행을 비워야 다음 업로드 숫자가 섞이지 않음)
    if (isFinished(progress)) {
      // 최종 값을 먼저 만들고 비움(다음 업로드는 새 Live Activity로)
      const finished = activity;
      const final = props();
      reset();
      const keep = final.failed > 0 ? DISMISS_FAILED_AFTER_MS : DISMISS_AFTER_MS;
      const loaded = getWidgets();
      if (finished && loaded) {
        void finished
          .end(loaded.after(new Date(Date.now() + keep)), final, new Date())
          .catch(() => {});
      }
      // 끝난 화면이 사라진 뒤 그 썸네일 파일을 지움(업로드마다 이름이 달라 새 업로드의 썸네일은 건드리지 않음)
      const shown = final.thumbnail;
      if (shown) setTimeout(() => deleteFile(shown), keep + 1_000);
      return;
    }
    if (unavailable) return;
    if (!activity) {
      const start = getWidgets()?.factory;
      if (!start) {
        unavailable = true;
        return;
      }
      // 누르면 사진함 탭(진행 바·다시 시도 버튼이 있는 곳)으로 열림
      activity = start.start(props(), UPLOAD_ACTIVITY_URL, staleDate());
      // 쉘 JS가 멈추면 같이 멈춰, 그때부터 오래된 것으로 보임
      heartbeat = setInterval(() => {
        try {
          void activity?.update(props(), staleDate()).catch(() => {});
        } catch {
          // 다음 진행이나 끝남에서 다시 알림
        }
      }, HEARTBEAT_MS);
      return;
    }
    void activity.update(props(), staleDate()).catch(() => {});
  } catch {
    unavailable = true;
  }
};

/**
 * 사진함 백그라운드 업로드의 Live Activity(다이나믹 아일랜드·잠금 화면, #660)
 * 여러 묶음을 한 줄로 합쳐 보이고, 모두 응답받으면 결과를 몇 초 보인 뒤 사라짐. 쉘 JS가 살아 있는 동안만 갱신됨
 */
export const uploadActivity = {
  /** 묶음 시작: 보낼 사진 수를 더함 */
  add(count: number) {
    progress = addPhotos(progress, count);
    render();
  },
  /** 사진 하나의 응답(성공·실패) */
  settle(ok: boolean) {
    progress = settlePhoto(progress, ok);
    render();
  },
  /** 첫 썸네일을 위젯이 읽을 수 있는 폴더로 복사해 보임(만들지 못하면 사진 기호) */
  setThumbnail(uri: string) {
    const directory = getWidgets()?.widgetsDirectory;
    if (thumbnail || !directory) return;
    try {
      const target = new File(`${directory.replace(/\/$/, '')}/photo-upload-${Date.now()}.jpg`);
      new File(uri).copy(target);
      thumbnail = target.uri;
      render();
    } catch {
      // 썸네일 없이 진행
    }
  },
};
