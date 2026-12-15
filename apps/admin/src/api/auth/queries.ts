import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { TEMPORARY_ERROR } from '@/lib/messages';
import type { LoginInput } from './types';
import { createSession, deleteSession, getMe } from './api';
import { authKeys } from './keys';

// 계정명은 자주 바뀌지 않아 화면 이동마다 다시 받지 않음(만료는 다른 요청의 401로 알게 됨)
const ME_STALE_MS = 5 * 60_000;

/**
 * 접근 제어(route beforeLoad)와 사이드바 프로필이 같은 캐시 사용
 * 캐시가 빈 상태의 401은 「로그인 안 함」이라 공통 로그아웃 처리 대신 route가 로그인 화면으로 이동
 */
export const meQueryOptions = () =>
  queryOptions({
    queryKey: authKeys.me(),
    queryFn: ({ signal }) => getMe(signal),
    staleTime: ME_STALE_MS,
    retry: false,
    meta: { authCheck: true },
  });

/** 성공하면 관리자 정보를 캐시에 넣어 사이드바가 바로 표시. 네트워크·서버 오류는 공통 처리(9.1.3) */
export const useLoginMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: LoginInput) => createSession(input),
    meta: { errorMessage: TEMPORARY_ERROR },
    onSuccess: (result) => {
      if (result.status === 'success') queryClient.setQueryData(authKeys.me(), result.profile);
    },
  });
};

/**
 * 로그아웃(기능명세 9.3.1). 쿠키는 백엔드만 지울 수 있어 성공했을 때만 캐시 비움
 * 실패하면 쿠키가 남아 화면 유지. 이미 만료된 401은 공통 처리가 로그인 화면으로
 */
export const useLogoutMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => deleteSession(),
    meta: { errorMessage: TEMPORARY_ERROR },
    onSuccess: () => queryClient.clear(),
  });
};
