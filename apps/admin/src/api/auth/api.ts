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

// 로그아웃 응답은 본문을 쓰지 않음
const logoutSchema = z.unknown();

const toAdminProfile = (data: z.infer<typeof adminProfileSchema>): AdminProfile => ({
  username: data.username,
  profileImageUrl: data.profileImageUrl ?? null,
});

/**
 * 토큰은 백엔드가 httpOnly 쿠키로 주고 본문은 관리자 정보만
 * 401(계정 불일치)·400(빈 값)은 입력란 오류로 반환(기능명세 9.1.4)
 * 429·네트워크·서버 오류는 던져 공통 토스트로(9.1.3)
 */
export async function createSession(input: LoginInput): Promise<LoginResult> {
  try {
    const data = await requestData('v1/admin/auth/login', adminProfileSchema, 'adminLogin', {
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

/** 백엔드가 세션을 끝내고 쿠키 삭제 */
export async function deleteSession(): Promise<void> {
  await requestData('v1/admin/auth/logout', logoutSchema, 'adminLogout', { method: 'post' });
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
