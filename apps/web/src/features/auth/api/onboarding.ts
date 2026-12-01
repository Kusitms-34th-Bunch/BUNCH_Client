import type { ApiContract } from '@app/api-core';
import type { components } from '@app/api-core/generated';
import { z } from 'zod';
import { bffApi, parseData, requestData } from '@/shared/api/client/bffApi';

/** `GET /api/v1/members/me/onboarding` 응답. 로그인 뒤 어느 화면으로 보낼지 정하는 데만 씀 */
const onboardingSchema = z.object({
  memberId: z.number().int().positive(),
  signupStatus: z.enum(['IN_PROGRESS', 'COMPLETED']),
  termsAccepted: z.boolean(),
  defaultBunchId: z.number().int().positive().nullish(),
}) satisfies z.ZodType<ApiContract<components['schemas']['OnboardingResponse']>>;

export type OnboardingState = {
  /** 같은 기기에서 회원이 바뀌었는지 구분(제품 분석 익명 ID 분리) */
  memberId: number;
  signupStatus: 'IN_PROGRESS' | 'COMPLETED';
  termsAccepted: boolean;
  /** 서버가 정한 기본(마지막으로 쓴 유효한) 번치가 있는지 */
  hasDefaultBunch: boolean;
};

/** BFF 경로(`/api/` 뒤). 첫 진입에 먼저 보내는 요청(`earlySession`)도 같은 경로 */
export const ONBOARDING_PATH = 'members/me/onboarding';

const toOnboardingState = (onboarding: z.infer<typeof onboardingSchema>): OnboardingState => ({
  memberId: onboarding.memberId,
  signupStatus: onboarding.signupStatus,
  termsAccepted: onboarding.termsAccepted,
  hasDefaultBunch: onboarding.defaultBunchId != null,
});

/** 가입 진행 상태. 실패는 `ApiError`로 던짐 */
export const getOnboarding = async (signal?: AbortSignal): Promise<OnboardingState> =>
  toOnboardingState(
    await requestData(
      bffApi.get(ONBOARDING_PATH, { signal: signal ?? null }),
      onboardingSchema,
      'onboarding',
    ),
  );

/** 이미 받은 가입 상태 응답 본문을 `getOnboarding`과 같은 규칙으로 해석. 계약 위반은 `ApiError` */
export const readOnboarding = (json: unknown): OnboardingState =>
  toOnboardingState(parseData(json, onboardingSchema, 'onboarding'));
