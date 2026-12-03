import type { components } from '@app/api-core/generated';
import { isApiError, type ApiContract } from '@app/api-core';
import { z } from 'zod';
import type { AdminProfile, LoginInput, LoginResult } from './types';
import { requestData } from '../http';

type Schemas = components['schemas'];

const adminProfileSchema = z.object({
  username: z.string(),
  profileImageUrl: z.string().nullish(),
}) satisfies z.ZodType<ApiContract<Schemas['AdminProfileResponse']>>;

/** 토큰은 BFF가 쿠키로 옮기고 본문에서 지움 */
const bffLoginSchema = z.object({
  username: z.string(),
  profileImageUrl: z.string().nullish(),
}) satisfies z.ZodType<ApiContract<Omit<Schemas['AdminLoginResponse'], 'accessToken'>>>;

// 계약 미연결: BFF가 만드는 응답이라 생성 타입 없음. 본문을 쓰지 않아 unknown
const bffLogoutSchema = z.unknown();

const toAdminProfile = (data: z.infer<typeof adminProfileSchema>): AdminProfile => ({
  username: data.username,
  profileImageUrl: data.profileImageUrl ?? null,
});

/**
 * 401(계정 불일치)·400(빈 값)은 입력란 오류로 반환(기능명세 9.1.4)
 * 429·네트워크·서버 오류는 던져 공통 토스트로(9.1.3)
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

/** BFF는 백엔드 실패와 무관하게 쿠키 삭제 */
export async function deleteSession(): Promise<void> {
  await requestData('auth/logout', bffLogoutSchema, 'adminLogout', { method: 'post' });
}

export async function getMe(signal?: AbortSignal): Promise<AdminProfile> {
  const data = await requestData(
    'v1/admin/me',
    adminProfileSchema,
    'adminMe',
    signal ? { signal } : undefined,
  );
  return toAdminProfile(data);
}
