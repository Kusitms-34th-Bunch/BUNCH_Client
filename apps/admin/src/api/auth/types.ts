// 어드민 인증 서버 계약(API 명세 「어드민 로그인」·「어드민 내 정보 조회」)
export type LoginInput = { username: string; password: string };

/** 로그인한 관리자(사이드바 하단 프로필, 기능명세 9.1.3 로직 2) */
export type AdminProfile = {
  /** 관리자 계정명 */
  username: string;
  /** 프로필 이미지 주소. 지금은 늘 null */
  profileImageUrl: string | null;
};

/** 성공(관리자 정보) 또는 사용자 이름·비밀번호 불일치. 네트워크·서버 오류는 예외로 던짐 */
export type LoginResult = { status: 'success'; profile: AdminProfile } | { status: 'invalid' };
