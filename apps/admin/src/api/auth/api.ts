// 어드민 인증 요청 함수(React·TanStack Query와 무관). BFF가 토큰을 httpOnly 쿠키로 다룸(server/bff.ts)
import { ApiError, isApiError } from '@app/api-core';
import type { AdminProfile, LoginInput, LoginResult } from './types';
import { requestJson } from '../http';

/**
 * 로그인(`POST /api/v1/admin/auth/login`, BFF `auth/login`). 성공하면 BFF가 토큰을 쿠키로 저장
 * 401(사용자 이름 또는 비밀번호 틀림, 어느 쪽인지 알려 주지 않음)·400(빈 값)은 입력란 오류로 돌려줌(기능명세 9.1.4)
 * 429(시도 제한)·네트워크·서버 오류는 던져 공통 토스트로(9.1.3, 시도 제한은 화면에 따로 안내하지 않음)
 */
export async function createSession(input: LoginInput): Promise<LoginResult> {
  try {
    const profile = await requestJson<AdminProfile>('auth/login', { method: 'post', json: input });
    return { status: 'success', profile };
  } catch (error) {
    if (isApiError(error) && (error.status === 401 || error.status === 400)) {
      return { status: 'invalid' };
    }
    throw error;
  }
}

/** 로그아웃(`POST /api/v1/admin/auth/logout`). BFF는 실패해도 쿠키를 지움 */
export async function deleteSession(): Promise<void> {
  await requestJson<unknown>('auth/logout', { method: 'post' });
}

/**
 * 내 정보(`GET /api/v1/admin/me`). 로그인하지 않았거나 만료되면 401
 * 성공인데 계정명이 없으면 로그인 확인에 쓸 수 없어 서버 오류로 던짐(빈 계정명으로 관리 화면을 열지 않게)
 */
export async function getMe(signal?: AbortSignal): Promise<AdminProfile> {
  const data = await requestJson<Partial<AdminProfile> | null>(
    'v1/admin/me',
    signal ? { signal } : undefined,
  );
  if (typeof data?.username !== 'string') {
    throw new ApiError({ message: '응답 형식이 올바르지 않아요.', category: 'server', data });
  }
  return {
    username: data.username,
    profileImageUrl: typeof data.profileImageUrl === 'string' ? data.profileImageUrl : null,
  };
}
