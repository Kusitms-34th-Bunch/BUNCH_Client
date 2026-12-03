import type { components } from '@app/api-core/generated';

export type LoginInput = components['schemas']['AdminLoginRequest'];

/** 사이드바 하단 프로필(기능명세 9.1.3 로직 2) */
export type AdminProfile = {
  username: string;
  profileImageUrl: string | null;
};

/** invalid는 사용자 이름·비밀번호 불일치. 네트워크·서버 오류는 예외로 던짐 */
export type LoginResult = { status: 'success'; profile: AdminProfile } | { status: 'invalid' };
