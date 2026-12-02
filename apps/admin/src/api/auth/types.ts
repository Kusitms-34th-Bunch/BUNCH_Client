// 어드민 인증 타입. 서버 응답 모양은 api.ts의 zod 스키마가 정하고(생성 타입과 satisfies로 묶음), 화면은 아래 타입만 씀
import type { components } from '@app/api-core/generated';

/** 로그인 요청 본문(`AdminLoginRequest`) */
export type LoginInput = components['schemas']['AdminLoginRequest'];

/** 로그인한 관리자(사이드바 하단 프로필, 기능명세 9.1.3 로직 2) */
export type AdminProfile = {
  /** 관리자 계정명 */
  username: string;
  /** 프로필 이미지 주소. 없으면 null */
  profileImageUrl: string | null;
};

/** 성공(관리자 정보) 또는 사용자 이름·비밀번호 불일치. 네트워크·서버 오류는 예외로 던짐 */
export type LoginResult = { status: 'success'; profile: AdminProfile } | { status: 'invalid' };
