// 팀원 화면 피드백 서버 요청·참여 보관(docs/workflows/admin-feedback.md). 어드민 백엔드는 부르지 않음

/** 실행을 허용할 위젯 번들. 위젯을 바꾸면 bunch-team-tools `pnpm build`가 출력한 값으로 PR에서 바꿈 */
export const WIDGET_SHA256 = 'f65e3c801454b60ca6fb3acc04f805ded3645518dbd9d14b5bcf1df1ae2dfc8f';

const SESSION_KEY = 'bunch-feedback-session';
// 위젯이 따로 남기는 참여 사본·설정
const WIDGET_STORAGE_PREFIX = 'impakers-debug-';
export const JOIN_FAILED = '참여하지 못했어요. 잠시 후 다시 시도해 주세요.';

export interface FeedbackSession {
  token: string;
  user: { id: string; name: string; email: string };
  services: { serviceId: string; serviceName: string; role: string }[];
  expiresAt: string;
}

export type CloseReason = 'hide' | 'logout';

type MountWidget = (options: {
  endpoint: string;
  session: FeedbackSession;
  onClose: (reason: CloseReason) => void;
}) => () => void;

/** 참여 실패. codeRejected면 서비스 코드가 틀린 것 */
export class FeedbackJoinError extends Error {
  constructor(
    message: string,
    readonly codeRejected: boolean,
  ) {
    super(message);
  }
}

/** 참여가 만료됐거나 멤버에서 빠짐(다시 참여해야 함) */
export class FeedbackSessionExpiredError extends Error {}

export function readFeedbackSession(): FeedbackSession | null {
  try {
    const session = JSON.parse(
      localStorage.getItem(SESSION_KEY) ?? 'null',
    ) as FeedbackSession | null;
    if (session && Date.parse(session.expiresAt) > Date.now()) return session;
  } catch {
    // 깨진 값은 지우고 다시 참여
  }
  clearFeedbackSession();
  return null;
}

export function saveFeedbackSession(session: FeedbackSession) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

// 지운 횟수. 참여 요청 중에 지워졌으면(로그아웃·만료) 늦게 온 응답을 저장하지 않게 비교
let clearCount = 0;
export const feedbackClearCount = () => clearCount;

/** 참여와 위젯이 남긴 사본·설정까지 지움(위젯 로그아웃·만료·어드민 로그인·로그아웃) */
export function clearFeedbackSession() {
  clearCount += 1;
  // 저장소를 막은 브라우저(SecurityError)에서도 로그아웃·로그인 이동은 계속되게
  try {
    localStorage.removeItem(SESSION_KEY);
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(WIDGET_STORAGE_PREFIX)) localStorage.removeItem(key);
    }
  } catch {
    // 저장소 접근 차단, 지우기 생략
  }
}

const isSession = (body: Partial<FeedbackSession>): body is FeedbackSession =>
  typeof body.token === 'string' &&
  typeof body.expiresAt === 'string' &&
  Array.isArray(body.services) &&
  typeof body.user?.name === 'string';

export async function joinFeedback(
  endpoint: string,
  name: string,
  code: string,
  signal?: AbortSignal,
) {
  const response = await fetch(`${endpoint}/auth/join`, {
    method: 'POST',
    signal: signal ?? null,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, code }),
  }).catch(() => {
    throw new FeedbackJoinError(JOIN_FAILED, false);
  });
  const body = (await response.json().catch(() => ({}))) as Partial<FeedbackSession> & {
    message?: string;
  };
  if (response.ok && isSession(body)) return body;
  // 서버 문구(코드 불일치·잠시 후 다시)를 그대로 보여 줌
  throw new FeedbackJoinError(
    (!response.ok && body.message) || JOIN_FAILED,
    response.status === 403,
  );
}

const toHex = (buffer: ArrayBuffer) =>
  Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, '0')).join('');

async function fetchWidget(endpoint: string, session: FeedbackSession) {
  const response = await fetch(`${endpoint}/widget.js`, {
    headers: {
      Authorization: `Bearer ${session.token}`,
      'X-Service-Id': session.services[0]?.serviceId ?? '',
    },
  });
  if (response.status === 401 || response.status === 403) throw new FeedbackSessionExpiredError();
  if (!response.ok) throw new Error(`widget.js ${response.status}`);
  const bytes = await response.arrayBuffer();
  // 피드백 서버·저장소가 털려도 바뀐 코드는 어드민 출처에서 실행하지 않음
  if (toHex(await crypto.subtle.digest('SHA-256', bytes)) !== WIDGET_SHA256) {
    throw new Error('widget.js 해시 불일치');
  }
  const url = URL.createObjectURL(new Blob([bytes], { type: 'text/javascript' }));
  try {
    return ((await import(/* @vite-ignore */ url)) as { mount: MountWidget }).mount;
  } finally {
    URL.revokeObjectURL(url);
  }
}

let widget: Promise<MountWidget> | undefined;

/** 위젯 모듈은 새로고침 전까지 한 번만 실행(콘솔 가로채기 중복 방지), 다시 열면 mount만. 실패하면 다음에 다시 받음 */
export function loadFeedbackWidget(endpoint: string, session: FeedbackSession) {
  widget ??= fetchWidget(endpoint, session).catch((error: unknown) => {
    widget = undefined;
    throw error;
  });
  return widget;
}
