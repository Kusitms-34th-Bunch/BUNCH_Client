// 어드민 인증 요청 함수(React·TanStack Query와 무관). BFF가 토큰을 httpOnly 쿠키로 다룸(server/bff.ts)
import type { components } from '@app/api-core/generated';
import { isApiError, type ApiContract } from '@app/api-core';
import { z } from 'zod';
import type { AdminProfile, LoginInput, LoginResult } from './types';
import { requestData } from '../http';

type Schemas = components['schemas'];

/** 내 정보 응답(`GET /api/v1/admin/me`) */
const adminProfileSchema = z.object({
  username: z.string(),
  profileImageUrl: z.string().nullish(),
}) satisfies z.ZodType<ApiContract<Schemas['AdminProfileResponse']>>;

/** BFF 로그인 응답. 백엔드 `AdminLoginResponse`에서 토큰을 뺀 것(server/bff.ts가 쿠키로 옮기고 본문에서 지움) */
const bffLoginSchema = z.object({
  username: z.string(),
  profileImageUrl: z.string().nullish(),
}) satisfies z.ZodType<ApiContract<Omit<Schemas['AdminLoginResponse'], 'accessToken'>>>;

// 계약 미연결: BFF가 직접 만드는 응답이라 생성 타입이 없음. 본문은 쓰지 않고 성공 envelope인지만 봐서, 모양이 바뀌어도 로그아웃이 실패로 뒤집히지 않게 unknown
const bffLogoutSchema = z.unknown();

const toAdminProfile = (data: z.infer<typeof adminProfileSchema>): AdminProfile => ({
  username: data.username,
  profileImageUrl: data.profileImageUrl ?? null,
});

/**
 * 로그인(`POST /api/v1/admin/auth/login`, BFF `auth/login`). 성공하면 BFF가 토큰을 쿠키로 저장
 * 401(사용자 이름 또는 비밀번호 틀림, 어느 쪽인지 알려 주지 않음)·400(빈 값)은 입력란 오류로 돌려줌(기능명세 9.1.4)
 * 429(시도 제한)·네트워크·서버 오류·응답 계약 위반은 던져 공통 토스트로(9.1.3, 시도 제한은 화면에 따로 안내하지 않음)
 */
export async function createSession(input: LoginInput): Promise<LoginResult> {
  try {
    const data = await requestData('auth/login', bffLoginSchema, 'adminLogin', {
      method: 'post',
      json: input,
    });
    return { status: 'success', profile: toAdminProfile(data) };
  } catch (error) {
    if (isApiError(error) && (error.status === 401 || error.status === 400)) {
      return { status: 'invalid' };
    }
    throw error;
  }
}

/** 로그아웃(`POST /api/v1/admin/auth/logout`). BFF는 실패해도 쿠키를 지움 */
export async function deleteSession(): Promise<void> {
  await requestData('auth/logout', bffLogoutSchema, 'adminLogout', { method: 'post' });
}

/** 내 정보(`GET /api/v1/admin/me`). 로그인하지 않았거나 만료되면 401, 계정명이 없는 응답은 계약 위반으로 던짐 */
export async function getMe(signal?: AbortSignal): Promise<AdminProfile> {
  const data = await requestData(
    'v1/admin/me',
    adminProfileSchema,
    'adminMe',
    signal ? { signal } : undefined,
  );
  return toAdminProfile(data);
}
