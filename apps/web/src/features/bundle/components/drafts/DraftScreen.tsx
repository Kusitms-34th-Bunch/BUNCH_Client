'use client';

import { Button, ConfirmDialog, toast } from '@app/design-system';
import { useState } from 'react';
import { usePreservedCallback } from 'react-simplikit';
import { PageShell } from '@/shared/components/layout/PageShell';
import { useScreenOverlay } from '@/shared/hooks/overlay/useScreenOverlay';
import { useCurrentYear } from '@/shared/hooks/useCurrentYear';
import { buttonName } from '@/shared/lib/analytics/buttonName';
import type { DraftActions } from '../../hooks/useDraft';
import type { Draft, DraftViewer, SaveStatus } from '../../lib/types';
import { BUNDLE_MESSAGES } from '../../constants/messages';
import { getDraftAccess, isDraftCreator } from '../../lib/permissions';
import { getPublishBlockers, hasOtherEditors } from '../../lib/publish';
import { DraftComments } from './DraftComments';
import { DraftHeader } from './DraftHeader';
import { DraftMembers } from './DraftMembers';
import { DraftPhotos } from './DraftPhotos';
import { DraftPlaceDate } from './DraftPlaceDate';
import { DraftTitleField } from './DraftTitleField';
import { LeaveDraftDialog } from './LeaveDraftDialog';

type DraftScreenProps = {
  draft: Draft;
  viewer: DraftViewer;
  saveStatus: SaveStatus;
  /** 연결 끊김 배너를 보일지(보이는 동안 업로드 제한) */
  offline: boolean;
  /** 제목 문서를 불러오는 동안 false(제목 입력란을 읽기 전용으로 둠) */
  titleReady?: boolean;
  actions: DraftActions;
  /** 날짜 형식(올해 여부)의 기준 연도. 기본은 올해 */
  currentYear?: number | null | undefined;
  onBack: () => void;
  /** 나가기 확인 창에서 「나가기」를 눌렀을 때 */
  onLeave: () => void;
  onRetry: () => void;
  /** 업로드 조건을 모두 채운 권한자가 「업로드」를 눌렀을 때(공개 범위 화면으로 이동. 연결 전에는 생략) */
  onUpload?: (() => void) | undefined;
  /** 참여 멤버 관리 화면으로 가는 「추가」 카드(해당 화면 연결 전에는 생략) */
  onAddMember?: (() => void) | undefined;
  /** 사진을 눌렀을 때(그 사진의 상세로 이동하는 호출 지점) */
  onOpenPhoto?: ((_photoId: string) => void) | undefined;
  /** 「픽하기 >」를 눌렀을 때(대표 사진 투표 화면으로 이동) */
  onOpenPick?: (() => void) | undefined;
  /** 사진 추가 시트의 「번치 사진함에서 가져오기」 */
  onImportFromBunchBox: () => void;
  /** 사진 추가 시트의 「내 갤러리에서 가져오기」(더 담을 수 있는 장수와 함께) */
  onImportFromGallery: (_maxCount: number) => void;
  /** 갤러리에서 가져오는 중이면 고른 장수(칸 로딩과 사진 작업 중 표시에 씀) */
  galleryImporting?: number | undefined;
};

const notify = (message: string) => toast(message);
// 하단 「업로드」 버튼을 눌러 나는 안내는 버튼을 가리지 않게 그 위로 띄움
const notifyUpload = (message: string) => toast(message);

/**
 * 번들 작성(공동 편집) 화면: 고정 헤더와 연결 끊김 배너 아래로 참여 멤버, 제목, 사진, 코멘트, 위치·날짜(Figma `5664:100786`)
 * 헤더 「⋯」의 「번들 나가기」, 아래 고정 「업로드」는 권한과 필수 항목이 모두 맞을 때만 동작(공개 범위는 다음 화면에서 고름)
 * 참여 멤버가 아니면 보기만 하고 고치려 하면 안내
 */
export function DraftScreen({
  draft,
  viewer,
  saveStatus,
  offline,
  titleReady = true,
  actions,
  currentYear: currentYearProp,
  onBack,
  onLeave,
  onRetry,
  onUpload,
  onAddMember,
  onOpenPhoto,
  onOpenPick,
  onImportFromBunchBox,
  onImportFromGallery,
  galleryImporting,
}: DraftScreenProps) {
  const clientYear = useCurrentYear();
  const currentYear = currentYearProp ?? clientYear;
  const openOverlay = useScreenOverlay();
  // 내가 지금 입력 중인 영역(제목·내 코멘트): 내 멤버 카드의 초록 점과 제목·코멘트 옆 프로필에 보임
  const [selfEditing, setSelfEditing] = useState<'title' | 'comment' | undefined>(undefined);
  const endSelfEditing = (field: 'title' | 'comment') =>
    setSelfEditing((current) => (current === field ? undefined : current));
  const baseAccess = getDraftAccess(draft, viewer);
  // 연결이 끊긴 동안은 수정을 막음(끊긴 사이의 수정은 서버에 닿지 않으므로 받지 않음, 기능 spec 4.3.14)
  const access = offline ? { ...baseAccess, canEdit: false } : baseAccess;
  // 공개 범위는 업로드를 누른 뒤 다음 화면에서 고르므로 이 화면의 조건에서는 뺌
  const blockers = getPublishBlockers(draft, { saveStatus, offline }).filter(
    (blocker) => blocker !== 'visibility',
  );
  const uploadReady = access.canPublish && blockers.length === 0;

  // 연결이 끊긴 동안의 편집은 흐리게 하지 않고 반응만 없앰(기능 spec 4.3.14), 참여 멤버가 아니면 안내
  const denyEdit = () => {
    if (offline && baseAccess.canEdit) return;
    notify(BUNDLE_MESSAGES.editOnlyParticipants);
  };

  // 안내 순서: 참여 멤버가 아님 → 권한 없음 → 필수 항목 부족(기능 spec 4.3.12), 막혔으면 안내하고 true
  const blockUpload = () => {
    if (!access.participant) notifyUpload(BUNDLE_MESSAGES.editOnlyParticipants);
    else if (!access.canPublish) notifyUpload(BUNDLE_MESSAGES.uploadForbidden);
    // 저장이 끝나지 않아 막힌 경우는 입력 부족과 다른 안내
    else if (blockers.includes('unsaved')) notifyUpload(BUNDLE_MESSAGES.uploadUnsaved);
    else if (blockers.length === 1 && blockers[0] === 'saving')
      notifyUpload(BUNDLE_MESSAGES.uploadSaving);
    else if (blockers.length > 0) notifyUpload(BUNDLE_MESSAGES.uploadIncomplete);
    else return false;
    return true;
  };
  // 나 말고 편집 중인 멤버가 있으면 확인 창을 거치고(계속하기), 아니면 바로 공개 범위 화면으로
  // 창이 열려 있는 사이 멤버·연결·저장 상태가 바뀌었을 수 있어 넘어가기 전에 한 번 더 검사
  const continueUpload = usePreservedCallback(() => {
    if (!blockUpload()) onUpload?.();
  });
  const upload = () => {
    if (blockUpload()) return;
    if (!hasOtherEditors(draft.editing, viewer.memberId)) return onUpload?.();
    // 나 말고 편집 중인 멤버가 있을 때만(Figma `5699:106129`), 「계속하기」를 눌러야 공개 범위 화면으로 감
    openOverlay((rootProps, close) => (
      <ConfirmDialog
        {...rootProps}
        title={BUNDLE_MESSAGES.uploadEditingTitle}
        description={BUNDLE_MESSAGES.uploadEditingDescription}
        confirmLabel={BUNDLE_MESSAGES.uploadEditingContinue}
        cancelLabel={BUNDLE_MESSAGES.cancel}
        onConfirm={() => {
          close();
          continueUpload();
        }}
      />
    ));
  };

  return (
    <PageShell
      header={
        <DraftHeader
          saveStatus={saveStatus}
          offline={offline}
          canLeave={access.participant}
          onBack={onBack}
          onLeave={() =>
            openOverlay((rootProps, close) => (
              <LeaveDraftDialog
                {...rootProps}
                onConfirm={() => {
                  close();
                  onLeave();
                }}
                creator={isDraftCreator(draft, viewer)}
              />
            ))
          }
          onRetry={onRetry}
        />
      }
      bottom={
        // 안전 영역은 AppFrame이 이미 띄우므로 버튼 아래 간격만
        <div className="bg-surface-primary border-border-tertiary pt-padding-p7 px-padding-p8 pb-s4 border-t">
          {/* 조건을 못 채우면 흐리게 두되 눌렀을 때 이유를 안내하도록 disabled 대신 aria-disabled */}
          <Button
            className="aria-disabled:bg-surface-disabled aria-disabled:text-text-disabled w-full aria-disabled:cursor-not-allowed"
            aria-disabled={uploadReady ? undefined : true}
            onClick={upload}
            {...buttonName('draft_upload')}
          >
            {BUNDLE_MESSAGES.upload}
          </Button>
        </div>
      }
    >
      <h1 className="sr-only">번들 작성</h1>
      <DraftMembers
        draft={draft}
        viewer={viewer}
        access={access}
        onAddMember={onAddMember}
        onRemoveMember={actions.removeMember}
      />
      <DraftTitleField
        draft={draft}
        viewer={viewer}
        selfEditing={selfEditing === 'title'}
        onEditStart={() => setSelfEditing('title')}
        onEditEnd={() => {
          endSelfEditing('title');
          actions.saveNow();
          actions.presence.blur('TITLE');
        }}
        editable={access.canEdit}
        onChange={actions.setTitle}
        onComposing={actions.setTitleComposing}
        loading={!titleReady}
        onDenied={denyEdit}
      />
      <DraftPhotos
        draft={draft}
        access={access}
        onRemovePhoto={actions.removePhoto}
        onMovePhoto={actions.movePhoto}
        onDragChange={actions.setPhotoDragging}
        presence={actions.presence}
        onDenied={denyEdit}
        onOpenPhoto={onOpenPhoto}
        onOpenPick={onOpenPick}
        onImportFromBunchBox={onImportFromBunchBox}
        onImportFromGallery={(maxCount) => {
          if (!offline) onImportFromGallery(maxCount);
        }}
        galleryImporting={galleryImporting}
      />
      <DraftComments
        draft={draft}
        viewer={viewer}
        selfWriting={selfEditing === 'comment'}
        onWriteStart={() => setSelfEditing('comment')}
        onWriteEnd={() => {
          endSelfEditing('comment');
          actions.saveNow();
          actions.presence.blur('COMMENT');
        }}
        editable={access.canEdit}
        onChange={actions.setComment}
        onDenied={denyEdit}
      />
      <DraftPlaceDate
        draft={draft}
        actions={actions}
        editable={access.canEdit}
        participant={access.participant}
        currentYear={currentYear}
        onDenied={denyEdit}
      />
    </PageShell>
  );
}
