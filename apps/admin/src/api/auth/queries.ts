import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { TEMPORARY_ERROR } from '@/lib/messages';
import type { LoginInput } from './types';
import { createSession, deleteSession, getMe } from './api';
import { authKeys } from './keys';

// 계정명은 자주 바뀌지 않아 화면 이동마다 다시 받지 않음(만료는 다른 요청의 401로 알게 됨)
const ME_STALE_MS = 5 * 60_000;

/**
 * 로그인한 관리자. 접근 제어(route beforeLoad)와 사이드바 프로필이 같은 캐시를 씀
 * 캐시가 빈 상태의 401은 「로그인 안 함」이라 공통 로그아웃 처리(`meta.authCheck`)를 타지 않고 route가 로그인 화면으로 보냄
 * 로그인한 뒤 다시 받은 401(만료)은 다른 요청처럼 공통 처리
 */
export const meQueryOptions = () =>
  queryOptions({
    queryKey: authKeys.me(),
    queryFn: ({ signal }) => getMe(signal),
    staleTime: ME_STALE_MS,
    retry: false,
    meta: { authCheck: true },
  });

/**
 * 로그인 요청. 결과(성공·불일치)에 따른 입력란 오류와 초점은 화면이 정함
 * 성공하면 받은 관리자 정보를 캐시에 넣어 사이드바가 바로 그림. 네트워크·서버 오류 안내는 공통 처리(9.1.3 예외 처리)
 */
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
 * 로그아웃(기능명세 9.3.1: 확인 없이 로그아웃하고 로그인 화면으로)
 * BFF가 응답하면 백엔드 로그아웃 결과와 관계없이 쿠키를 지워 성공. 그때만 캐시를 비움(이전 관리자의 화면 데이터가 남지 않게, 로그인 화면이 남은 내 정보로 되돌리지 않게)
 * BFF에 닿지 못하면(네트워크·시간 초과) 쿠키가 남아 있어 실패 토스트를 띄우고 화면을 그대로 둠. 이동은 화면이 정함
 */
export const useLogoutMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => deleteSession(),
    meta: { errorMessage: TEMPORARY_ERROR },
    onSuccess: () => queryClient.clear(),
  });
};
