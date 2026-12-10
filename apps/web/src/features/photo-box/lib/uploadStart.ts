import { isPageVisible } from './uploadStatus';

export type UploadSource = 'album' | 'camera';

/** 선택기가 올라와 화면을 덮는 데 걸리는 시간. 그 뒤에 준비 중 줄을 깔아 고르기 전에는 보이지 않게 함 */
export const PREPARE_AFTER_PICKER_MS = 600;

/** 번들 작성 화면의 「내 갤러리에서 가져오기」처럼 사진함 올리기를 다른 흐름에서 쓸 때의 옵션 */
export type UploadStartOptions = {
  /** 선택창에서 고를 수 있는 최대 장수(기본은 쉘 기본값 50장) */
  limit?: number | undefined;
  /** false면 결과 토스트에 「다시 시도」를 붙이지 않음(기본 true, 기능 spec 4.3.7) */
  retry?: boolean | undefined;
  /** true면 올리지 못한 사진이 있을 때만 결과 토스트를 띄움(올라간 사진은 번들에 바로 보이므로 성공 안내가 필요 없음) */
  failuresOnly?: boolean | undefined;
  /** 사진을 고른 직후(올리기 전)에 고른 장수를 알림 */
  onPicked?: ((_count: number) => void) | undefined;
  /**
   * true면 진행과 결과를 사진함 상단 업로드 상태 줄(`uploadStatusStore`)로 보이고, 결과 토스트는 「다시 시도」할 사진이 있을 때만 띄움
   * 사진함 화면에서 올릴 때만 씀(번들 작성 화면에는 상태 줄이 없음)
   */
  statusLine?: boolean | undefined;
};

/**
 * 한 번 올리기의 결과
 * - `unavailable`: 쉘이 없거나 이전 쉘이라 올리지 못함(안내는 띄움), `failed`: 선택창을 열지 못함, `canceled`: 고르지 않음·권한 거부
 * - `done`: 올렸음. `photoIds`는 사진함에 들어간 사진(새로 저장·합쳐짐·내가 이미 올린 같은 사진)의 id를 고른 순서대로, `failed`는 올리지 못한 수
 * - `unidentified`: 사진함에는 있지만 id를 모르는 수(쉘 백그라운드 전송의 빈 응답 본문 등)
 */
export type UploadStartResult = {
  status: 'unavailable' | 'failed' | 'canceled' | 'done';
  photoIds: string[];
  failed: number;
  unidentified: number;
};

export const nothingUploaded = (status: UploadStartResult['status']): UploadStartResult => ({
  status,
  photoIds: [],
  failed: 0,
  unidentified: 0,
});

// 페이지가 보이면 바로, 숨어 있으면 다시 보일 때 한 번 실행
export const whenPageVisible = (run: () => void) => {
  if (isPageVisible()) {
    run();
    return;
  }
  const onChange = () => {
    if (!isPageVisible()) return;
    document.removeEventListener('visibilitychange', onChange);
    run();
  };
  document.addEventListener('visibilitychange', onChange);
};
