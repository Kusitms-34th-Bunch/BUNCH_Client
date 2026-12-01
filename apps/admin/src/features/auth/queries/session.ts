import { useMutation } from '@tanstack/react-query';
import { createSession, type LoginInput } from '@/api/auth';

/** 로그인 요청. 결과(성공·불일치)와 실패 처리는 화면이 정함(입력란 오류·토스트) */
export const useLoginMutation = () =>
  useMutation({ mutationFn: (input: LoginInput) => createSession(input) });
