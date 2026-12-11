'use client';

import { isApiError } from '@app/api-core';
import { Button, Header, PageHeader, TextField, toast } from '@app/design-system';
import { useRouter } from 'next/navigation';
import { useId, useRef, useState } from 'react';
import { replaceTabPath } from '@/shared/bridge/client';
import { HeaderBackButton } from '@/shared/components/layout/HeaderBackButton';
import { PageShell } from '@/shared/components/layout/PageShell';
import { LATE_OVERLAY_MS, PageLoading } from '@/shared/components/loading/PageLoading';
import { useRefocusWhenEnabled } from '@/shared/hooks/overlay/useRefocusWhenEnabled';
import { buttonName } from '@/shared/lib/analytics/buttonName';
import { readClipboardText } from '@/shared/lib/native/clipboard';
import { INVITATION_ERROR_CODES, ONBOARDING_MESSAGES } from '../../constants/messages';
import { ONBOARDING_PATHS } from '../../constants/paths';
import { useJoinInvitationFlow } from '../../contexts/joinInvitationContext';
import { useExitFlowDialog } from '../../hooks/useExitFlowDialog';
import { usePrefetchNextSteps } from '../../hooks/usePrefetchNextSteps';
import { isInviteInput } from '../../lib/inviteLink';
import { useVerifyInvitationMutation } from '../../queries/invitations';

/**
 * 초대받은 번치 참여의 첫 화면: 초대 링크(또는 코드)를 입력하고 「완료」로 서버에 확인
 * 참여할 수 있는 초대면 확인한 카드를 흐름 상태에 남기고 초대 확인 화면으로 이동. 이 단계에서는 참여하지 않음
 * 참여할 수 없으면(무효·정원·소속 한도·이미 참여) 화면에 머물며 이유를 토스트로 알리고 입력값은 그대로 둠(기획 2.5.4)
 */
export function BunchJoin() {
  const router = useRouter();
  usePrefetchNextSteps(ONBOARDING_PATHS.joinBunchInvitation);
  const inputId = useId();
  const [link, setLink] = useState('');
  // 붙여넣기로 채운 직후에만 스크린 리더에 알림(직접 고치면 사라짐)
  const [pasted, setPasted] = useState(false);
  const flow = useJoinInvitationFlow();
  const verify = useVerifyInvitationMutation();
  // 같은 틱에 연달아 눌러도 한 번만 보내도록 ref로 막음(state 갱신 전에는 isPending이 아직 false)
  const submitted = useRef(false);
  // 확인에 성공해 다음 화면으로 넘어가는 중(덮개가 없어 이동이 끝날 때까지 「완료」를 잠금)
  const [leaving, setLeaving] = useState(false);
  const submitDisabled = link.trim() === '' || verify.isPending || leaving;
  const [submitRef, refocusSubmit] = useRefocusWhenEnabled<HTMLButtonElement>(!submitDisabled);

  const openExitDialog = useExitFlowDialog({
    title: '번치 참여를 그만둘까요?',
    description: '지금 나가면 번치에 참여하지 않고 피드로 이동해요.',
    cancelLabel: '계속 참여하기',
    onExit: () => replaceTabPath(ONBOARDING_PATHS.feed, (href) => router.replace(href)),
  });

  const paste = async () => {
    const text = await readClipboardText();
    if (text) {
      // 붙여넣기에 성공하면 입력창에 초점을 주지 않아 키보드가 올라오지 않음(바로 완료할 수 있음). 채워진 것은 상태 알림으로 전함
      setLink(text);
      setPasted(true);
      return;
    }
    // 읽지 못하면(권한 거부·비어 있음) 이전 붙여넣기 알림을 지우고 입력창에서 직접 붙여넣을 수 있게 포커스를 줌
    setPasted(false);
    document.getElementById(inputId)?.focus();
  };

  const submit = () => {
    const value = link.trim();
    if (submitted.current) return;
    // 형식이 아니면 서버에 묻지 않음(무효 입력 횟수 제한에 걸리지 않게)
    if (!isInviteInput(value)) {
      toast(ONBOARDING_MESSAGES.invalidInvitation);
      return;
    }
    submitted.current = true;
    // 확인이 실패해도 이전 붙여넣기 알림이 다시 나오지 않게 지움
    setPasted(false);
    verify.mutate(value, {
      onSuccess: ({ card, eligibility }) => {
        if (eligibility === 'AVAILABLE' || eligibility === 'ALREADY_MEMBER') setLeaving(true);
        else submitted.current = false;
        if (eligibility === 'AVAILABLE') {
          flow.setVerified({ invitation: value, card });
          // 뒤로 가기로 링크를 수정할 수 있도록 push 적용
          router.push(ONBOARDING_PATHS.joinBunchInvitation);
        } else if (eligibility === 'ALREADY_MEMBER') {
          // 오류로 막지 않고 알린 뒤 번치로 이동(기획 2.5.4)
          replaceTabPath(ONBOARDING_PATHS.feed, (href) => router.replace(href), {
            toast: ONBOARDING_MESSAGES.alreadyMember,
          });
        } else {
          refocusSubmit();
          toast(
            eligibility === 'FULL' ? ONBOARDING_MESSAGES.fullBunch : ONBOARDING_MESSAGES.bunchLimit,
          );
        }
      },
      onError: (error) => {
        submitted.current = false;
        refocusSubmit();
        // 없거나 만료·폐기된 초대는 서버가 구분하지 않아 같은 문구(링크 존재 여부를 드러내지 않음)
        toast(
          isApiError(error) && error.code === INVITATION_ERROR_CODES.invalid
            ? ONBOARDING_MESSAGES.invalidInvitation
            : ONBOARDING_MESSAGES.temporaryFailure,
        );
      },
    });
  };

  return (
    <PageShell
      header={
        <Header
          leading={
            <HeaderBackButton
              // 확인 중·이동 중에는 무시(나가기 창이 뜬 채 늦게 온 성공이 다음 화면으로 넘기지 않게)
              onClick={() => {
                if (!verify.isPending && !leaving) openExitDialog();
              }}
            />
          }
        />
      }
      bottom={
        <div className="pt-padding-p5 px-padding-p8">
          <Button
            className="w-full"
            ref={submitRef}
            disabled={submitDisabled}
            onClick={submit}
            {...buttonName('bunch_join_code_submit')}
          >
            완료
          </Button>
        </div>
      }
    >
      {/* 확인 중·붙여넣기 완료를 스크린 리더에 알림(화면에는 숨김) */}
      <p role="status" className="sr-only">
        {verify.isPending ? '초대를 확인하는 중이에요' : pasted ? '초대 링크를 붙여넣었어요' : ''}
      </p>
      {/* 짧은 동작이라 버튼만 비활성, 1초를 넘기면 그때 덮음(motion.md 로딩 상태) */}
      {verify.isPending || leaving ? <PageLoading delayMs={LATE_OVERLAY_MS} /> : null}
      <PageHeader title="초대받은 번치에 참여해볼까요?" />
      <div className="pt-s6 px-padding-p8">
        <TextField
          id={inputId}
          label="초대 링크"
          placeholder="초대 링크를 붙여넣어 주세요"
          value={link}
          onChange={(event) => {
            setLink(event.target.value);
            setPasted(false);
          }}
          inputMode="url"
          // 키보드 완료 키는 「완료」 버튼과 같음(#579)
          onEnterKey={() => {
            if (!submitDisabled) submit();
          }}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          action={
            <Button variant="secondary" size="sm" onClick={() => void paste()}>
              붙여넣기
            </Button>
          }
        />
      </div>
    </PageShell>
  );
}
