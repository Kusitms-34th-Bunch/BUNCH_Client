'use client';

import { isApiError } from '@app/api-core';
import { Button, PageHeader, toast } from '@app/design-system';
import { useEffect, useRef, useState } from 'react';
import type { CheckNickname } from '@/shared/hooks/profile/useNicknameAvailability';
import { checkNicknameAvailability } from '@/shared/api/nickname';
import { prohibitedFieldsOf } from '@/shared/api/prohibitedWord';
import { LATE_OVERLAY_MS, PageLoading } from '@/shared/components/loading/PageLoading';
import { ProfileFields } from '@/shared/components/profile/ProfileFields';
import { ProfilePhotoField } from '@/shared/components/profile/ProfilePhotoField';
import { COMMON_MESSAGES } from '@/shared/constants/messages';
import { useRefocusWhenEnabled } from '@/shared/hooks/overlay/useRefocusWhenEnabled';
import { EMPTY_PROFILE_VALUES, useProfileFields } from '@/shared/hooks/profile/useProfileFields';
import { useScrollFocusedIntoView } from '@/shared/hooks/scroll/useScrollFocusedIntoView';
import { buttonName } from '@/shared/lib/analytics/buttonName';
import { closeKeyboard, dismissKeyboard } from '@/shared/lib/keyboard';
import { normalizeNickname } from '@/shared/lib/profile/nickname';
import { useTermsAgreement } from '../../contexts/termsAgreementContext';
import { useRegisterMutation } from '../../queries/signup';
import { SignupFrame } from './SignupFrame';

type ProfileSetupProps = {
  /** 닉네임 중복 확인 호출. 기본은 서버 확인, 테스트에서 대체하고 null이면 확인하지 않음 */
  checkNickname?: CheckNickname | null | undefined;
};

/** 프로필 저장 실패 문구(기획 1.4.7). 닉네임 중복·금칙어는 입력란 아래 문구로 따로 안내 */
const SAVE_FAILURE_MESSAGE = COMMON_MESSAGES.temporaryFailure;
/** 닉네임 중복(`POST /members/me/registration`의 409 오류 코드) */
const NICKNAME_TAKEN_CODE = 'USER_002';

/**
 * 가입 마지막 단계인 프로필 작성 화면
 * 닉네임(필수)이 규칙에 맞고 중복이 아닐 때만 시작하기 활성화. 출생연도·성별은 선택 약관(추가 개인정보)에 동의했을 때만 보임
 * 시작하기는 프로필(사진 포함)을 서버에 저장하고 가입 상태를 다시 읽은 뒤 이동. 닉네임 중복은 입력란 아래 문구, 그 밖의 실패는 토스트
 */
export function ProfileSetup({ checkNickname = checkNicknameAvailability }: ProfileSetupProps) {
  useScrollFocusedIntoView();
  const { agreed } = useTermsAgreement();
  const showDemographics = agreed.demographics;
  const fields = useProfileFields(EMPTY_PROFILE_VALUES, checkNickname ?? undefined);
  const register = useRegisterMutation();
  // 고른 사진(조정을 마친 JPEG data URL). 없으면 기본 이미지
  const [photo, setPhoto] = useState<string>();
  const containerRef = useRef<HTMLDivElement>(null);
  const startDisabled = !fields.isValid || register.isPending || register.isSuccess;
  const [startRef, refocusStart] = useRefocusWhenEnabled<HTMLButtonElement>(!startDisabled);
  // 닉네임이 거절되면 입력란으로 초점. 저장 중 잠금(inert)이 풀린 렌더 뒤에야 초점을 받을 수 있어 미룸
  const [nicknameFocusRequest, setNicknameFocusRequest] = useState(0);
  const handledNicknameFocus = useRef(0);
  useEffect(() => {
    if (register.isPending || handledNicknameFocus.current === nicknameFocusRequest) return;
    handledNicknameFocus.current = nicknameFocusRequest;
    // 첫 입력란(닉네임). 사진 선택용 숨은 파일 입력은 제외
    containerRef.current?.querySelector<HTMLInputElement>('input:not([type="file"])')?.focus();
  }, [register.isPending, nicknameFocusRequest]);

  const start = async () => {
    if (register.isPending || register.isSuccess) return;
    closeKeyboard();
    const { nickname, birthYear, gender } = fields.values;
    try {
      await register.mutateAsync({
        nickname: normalizeNickname(nickname),
        demographicsConsent: showDemographics,
        ...(showDemographics && birthYear !== '' ? { birthYear: Number(birthYear) } : {}),
        ...(showDemographics && gender ? { gender } : {}),
        ...(photo ? { photo } : {}),
      });
    } catch (error) {
      const taken = isApiError(error) && error.code === NICKNAME_TAKEN_CODE;
      // 그사이 금칙어 목록에 단어가 추가됐을 수 있음(기능명세 1.4.7)
      const prohibited = prohibitedFieldsOf(error)?.includes('nickname') ?? false;
      if (taken || prohibited) {
        fields.markNicknameRejected(prohibited ? 'prohibited' : 'taken');
        // 시작하기가 비활성이 되므로 포커스를 닉네임 입력으로 돌려 바로 고칠 수 있게 함(잠금이 풀린 뒤)
        setNicknameFocusRequest((count) => count + 1);
      } else {
        refocusStart();
        toast(SAVE_FAILURE_MESSAGE);
      }
    }
    // 성공하면 이동하지 않음: 가입 상태를 다시 읽은 가드(AuthGate)가 가입 완료 사용자를 도착 화면으로 보냄
  };

  return (
    <>
      {/* 저장·이동 상태를 스크린 리더에 알림(aria-busy만으로는 읽히지 않는 경우가 많음, 화면에는 숨김). 잠긴 영역 밖이어야 읽힘 */}
      <p role="status" className="sr-only">
        {register.isPending
          ? '프로필을 저장하는 중이에요'
          : register.isSuccess
            ? '화면을 이동하는 중이에요'
            : ''}
      </p>
      {/* 짧은 동작이라 버튼만 비활성, 1초를 넘기면 그때 덮음(motion.md 로딩 상태) */}
      {register.isPending || register.isSuccess ? <PageLoading delayMs={LATE_OVERLAY_MS} /> : null}
      <div
        ref={containerRef}
        className="flex min-h-0 flex-1 flex-col"
        onPointerDown={dismissKeyboard}
        // 저장 중에는 보낸 값과 화면이 어긋나지 않게, 가입을 마친 뒤에는 도착 화면으로 넘어가는 동안 잠금(덮개 대신). 실패하면 풀림
        inert={register.isPending || register.isSuccess}
      >
        <SignupFrame
          bottom={
            <div className="px-padding-p8 pt-padding-p7">
              <Button
                ref={startRef}
                {...buttonName('signup_profile_submit')}
                className="w-full"
                // 누르면 바로 비활성으로 바꿔 눌렸음을 보이고 저장이 끝나면 덮개 없이 넘어감(짧은 저장은 화면을 덮지 않음)
                disabled={startDisabled}
                aria-busy={register.isPending || undefined}
                onClick={() => void start()}
              >
                BUNCH 시작하기
              </Button>
            </div>
          }
        >
          <PageHeader
            title="먼저 나를 소개해 볼까요?"
            description="BUNCH에서 사용할 닉네임과 프로필 사진을 설정해 주세요."
          />
          <div className="pt-s18 flex flex-col items-center">
            <ProfilePhotoField value={photo} onChange={setPhoto} />
          </div>
          <div className="pt-s14 px-padding-p8">
            <ProfileFields
              fields={fields}
              showDemographics={showDemographics}
              note={`출생연도와 성별은 서비스 개선을 위한 통계 분석에만 활용되며,\n다른 사용자에게 공개되지 않아요.`}
            />
          </div>
        </SignupFrame>
      </div>
    </>
  );
}
