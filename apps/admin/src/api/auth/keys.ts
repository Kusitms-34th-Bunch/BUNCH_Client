/** 어드민 인증(로그인한 관리자 정보) */
export const authKeys = {
  all: ['auth'] as const,
  me: () => [...authKeys.all, 'me'] as const,
};
