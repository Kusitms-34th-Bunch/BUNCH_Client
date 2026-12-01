// TODO(인증 연결 전 임시, #649): 인증 방식(백엔드 쿠키 또는 BFF)이 정해지면 서버 요청으로 교체하고 이 계정 삭제
// 화면 확인용 가짜 판정이라 보안 경계 아님. 백엔드 계정이 아니고 어디에서도 통하지 않으니 실제 계정에 재사용 금지(auth.spec.md)
const DEMO_ACCOUNT = { username: 'demo', password: 'demo' } as const;
const FAKE_DELAY_MS = 400;

export type LoginInput = { username: string; password: string };
/** 성공 또는 사용자 이름·비밀번호 불일치. 네트워크·서버 오류는 예외로 던짐 */
export type LoginResult = 'success' | 'invalid';

export async function createSession({ username, password }: LoginInput): Promise<LoginResult> {
  await new Promise((resolve) => setTimeout(resolve, FAKE_DELAY_MS));
  return username.trim() === DEMO_ACCOUNT.username && password === DEMO_ACCOUNT.password
    ? 'success'
    : 'invalid';
}
