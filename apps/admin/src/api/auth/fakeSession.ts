// TODO(인증 연결 전 임시, #649): 인증 방식(백엔드 쿠키 또는 BFF)이 정해지면 api.ts에 서버 요청을 쓰고 이 파일(임시 계정)을 지움
import type { LoginInput, LoginResult } from './types';
// 화면 확인용 가짜 판정이라 보안 경계 아님. 백엔드 계정이 아니고 어디에서도 통하지 않으니 실제 계정에 재사용 금지(auth.spec.md)
const DEMO_ACCOUNT = { username: 'demo', password: 'demo' } as const;
const FAKE_DELAY_MS = 400;

export async function createSession({ username, password }: LoginInput): Promise<LoginResult> {
  await new Promise((resolve) => setTimeout(resolve, FAKE_DELAY_MS));
  return username.trim() === DEMO_ACCOUNT.username && password === DEMO_ACCOUNT.password
    ? 'success'
    : 'invalid';
}
