import { useMutation } from '@tanstack/react-query';
import type { LoginInput } from '@/api/auth/types';
import { createSession } from '@/api/auth/api';
import { TEMPORARY_ERROR } from '@/lib/messages';

/**
 * 로그인 요청. 결과(성공·불일치)에 따른 입력란 오류와 초점은 화면이 정함
 * 네트워크·서버 오류 안내는 공통 처리(9.1.3 예외 처리)
 */
export const useLoginMutation = () =>
  useMutation({
    mutationFn: (input: LoginInput) => createSession(input),
    meta: { errorMessage: TEMPORARY_ERROR },
  });
