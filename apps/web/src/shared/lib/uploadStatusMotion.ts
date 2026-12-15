/**
 * 업로드 상태 줄의 시간(Figma 「Upload Status 애니메이션 스펙」 `7724:48227`, 사진함·피드 공통)
 * 진행 바 채움 → 기존 문구 나감 → 새 문구 들어옴 → 완료 유지 → 접힘 순서로 겹치지 않게 이어 재생함
 * 스펙의 채움 전 대기(450ms)는 넣지 않음. 진행 바는 칸 단위 대신 계속 차고(#669), 문구 교체는 완료 뒤 `fill`만큼 기다려 이어 감
 */
export const UPLOAD_STATUS_TIMING = {
  fill: 900,
  outDelay: 250,
  out: 320,
  in: 420,
  hold: 5000,
  collapse: 380,
} as const;

/** 스펙의 곡선 */
export const UPLOAD_STATUS_EASING = {
  out: 'cubic-bezier(0.4, 0, 1, 1)',
  in: 'cubic-bezier(0.2, 0, 0, 1)',
  collapse: 'cubic-bezier(0.4, 0, 0.2, 1)',
} as const;

const t = UPLOAD_STATUS_TIMING;
/** 완료 시점부터 문구가 나가기 시작할 때까지 */
export const UPLOAD_STATUS_OUT_AT = t.fill + t.outDelay;
/** 완료 시점부터 새 문구가 들어오기 시작할 때까지 */
export const UPLOAD_STATUS_IN_AT = UPLOAD_STATUS_OUT_AT + t.out;
/** 완료 시점부터 접히기 시작할 때까지 */
export const UPLOAD_STATUS_COLLAPSE_AT = UPLOAD_STATUS_IN_AT + t.in + t.hold;
/** 완료 시점부터 상태를 지울 때까지(접힘이 끝난 뒤) */
export const UPLOAD_STATUS_REMOVE_AT = UPLOAD_STATUS_COLLAPSE_AT + t.collapse;

/** 칸 안에서 다가가는 속도(시정수). 클수록 느리게 다가가 응답이 늦어도 오래 움직임 */
export const UPLOAD_FILL_CREEP_MS = 2500;
/** 끝났을 때 남은 부분을 채우는 속도. 결과 문구가 나가기 시작하는 시점(fill) 전에 거의 다 참 */
export const UPLOAD_FILL_FINISH_MS = 250;

/** 보이는 값을 상한 쪽으로 `elapsedMs`만큼 옮김. 가까울수록 느려지고, 상한이 더 낮아져도 뒤로 가지 않음 */
export const approachFill = (shown: number, ceiling: number, elapsedMs: number, tauMs: number) =>
  ceiling <= shown ? shown : ceiling - (ceiling - shown) * Math.exp(-elapsedMs / tauMs);
