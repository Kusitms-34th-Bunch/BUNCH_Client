// 로그인 서버 계약
export type LoginInput = { username: string; password: string };
/** 성공 또는 사용자 이름·비밀번호 불일치. 네트워크·서버 오류는 예외로 던짐 */
export type LoginResult = 'success' | 'invalid';
