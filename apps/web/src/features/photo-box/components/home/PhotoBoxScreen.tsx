'use client';
// 크기 유지: 선택 모드·끌기 이동·저장 중 상태를 플로팅 버튼·메뉴·inert·상태 낭독이 함께 읽는 한 화면

import { toast } from '@app/design-system';
import { FloatingButton, PhotoUploadSheet } from '@app/design-system/web';
import { useEffect, useRef, useState } from 'react';
import { FloatingButtonToastAnchor } from '@/shared/components/layout/FloatingButtonToastAnchor';
import { HideMainTabBar } from '@/shared/components/layout/HideMainTabBar';
import { PageShell } from '@/shared/components/layout/PageShell';
import { PageLoading } from '@/shared/components/loading/PageLoading';
import { useNativeFloatingButton } from '@/shared/hooks/native/useNativeFloatingButton';
import { useExitableOpen } from '@/shared/hooks/overlay/useExitableOpen';
import { useScreenOverlay } from '@/shared/hooks/overlay/useScreenOverlay';
import { useHoldScrollOnLeave } from '@/shared/hooks/scroll/useHoldScrollOnLeave';
import { useScrollInHistory } from '@/shared/hooks/scroll/useScrollInHistory';
import { useCurrentYear } from '@/shared/hooks/useCurrentYear';
import { buttonName } from '@/shared/lib/analytics/buttonName';
import { filterByMember, splitPhotos } from '@/shared/lib/photos/photoDate';
import { countSelectedByMember, type PhotoSelection } from '@/shared/lib/photos/selection';
import { ALL_MEMBERS, type PhotoBoxActions, type PhotoBoxState } from '@/shared/lib/photos/types';
import type { UploadStatus } from '../../lib/uploadStatus';
import { PHOTO_BOX_MESSAGES } from '../../constants/messages';
import { MemberFilterContext } from '../../contexts/memberFilter';
import { PhotoSelectionProvider } from '../../contexts/PhotoSelectionContext';
import { usePhotoSelectionFlow } from '../../hooks/usePhotoSelectionFlow';
import { LONG_PRESS_MS } from '../../lib/dragSelect';
import { readHistoryMemberFilter, writeHistoryMemberFilter } from '../../lib/memberFilterHistory';
import { MAX_PHOTOS_IN_BOX } from '../../lib/photoActions';
import { MemberFilter } from '../MemberFilter';
import { NoBunch } from '../NoBunch';
import { PhotoBoxEmpty } from '../PhotoBoxEmpty';
import { PhotoBoxError } from '../PhotoBoxError';
import { PhotoBoxMore } from '../PhotoBoxMore';
import { PhotoDragSelect } from '../PhotoDragSelect';
import { PhotoBoxHeader } from './PhotoBoxHeader';
import { PhotoBoxSkeleton } from './PhotoBoxSkeleton';
import { PhotoDragArea } from './PhotoDragArea';
import { PhotoSelectionMenu } from './PhotoSelectionMenu';
import { PhotoUploadStatus } from './PhotoUploadStatus';

// actions를 넘기지 않을 때(테스트·미리보기)의 기본 동작: 모두 성공하고 아무것도 사라지지 않음
const noopActions: PhotoBoxActions = {
  savePhotos: (ids) => Promise.resolve({ savedIds: ids, failedIds: [] }),
  deletePhotos: () => Promise.resolve({ removedCount: 0 }),
  refreshPhotos: () => Promise.resolve(),
  changePhotoDates: () => Promise.resolve(),
};

const noop = () => {};

// 확인 창 닫힘 전환(100ms)이 끝난 뒤에 초점을 옮기려는 지연
const DIALOG_CLOSE_MS = 150;

type PhotoBoxScreenProps = {
  state: PhotoBoxState;
  /** 저장·삭제 같은 서버·기기 동작 */
  actions?: PhotoBoxActions | undefined;
  /** 날짜 형식(올해 여부)의 기준 연도. 기본은 올해 */
  currentYear?: number | null | undefined;
  onRetry?: (() => void) | undefined;
  /** 첫 쪽 뒤의 쪽을 받다 실패했을 때 아래로 다시 스크롤하면 부름 */
  onLoadMore?: (() => void) | undefined;
  /** 맨 위에서 당겨서 새로고침(기능 spec 3.1.1). 선택 모드·저장·날짜 변경 중에는 당김을 끔 */
  onRefresh?: (() => Promise<void>) | undefined;
  /** 번치 이름을 눌렀을 때(번치 전환 시트 열기) */
  onBunchClick?: (() => void) | undefined;
  /** 번치 전환 시트가 열려 있는지 */
  switcherOpen?: boolean | undefined;
  /** 올리기 시트에서 방식을 골랐을 때(앨범·카메라 연동은 사진 올리기 이슈, 시트는 닫고 호출) */
  onUpload?: ((_source: 'album' | 'camera') => void) | undefined;
  /** 「번들 만들기」 확인 창에서 「예」를 눌렀을 때(고른 사진 id를 누른 순서대로 전달, 초안 생성·이동은 번들 작성 이슈) */
  onCreateBundle?: ((_selection: PhotoSelection) => void) | undefined;
  /** 이 번치의 업로드 상태(멤버 칩 아래 상태 줄). 없으면 줄이 자리를 차지하지 않음 */
  uploadStatus?: UploadStatus | undefined;
};

/** 사진함 탭 화면. 상태(로딩·오류·번치 없음·목록)를 받아 그리고 멤버 필터와 선택 모드(메뉴·저장·번들·삭제)를 관리 */
export function PhotoBoxScreen({
  state,
  actions = noopActions,
  currentYear: currentYearProp,
  onRetry,
  onLoadMore,
  onRefresh,
  onBunchClick,
  switcherOpen,
  onUpload,
  onCreateBundle,
  uploadStatus,
}: PhotoBoxScreenProps) {
  const clientYear = useCurrentYear();
  const currentYear = currentYearProp ?? clientYear;
  const [memberFilter, setMemberFilter] = useState(readHistoryMemberFilter);
  // 메뉴는 닫히는 모션이 끝날 때까지 화면에 남기므로 열림과 마운트를 따로 둠
  const menu = useExitableOpen();
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const openOverlay = useScreenOverlay();
  // 끌어서 날짜를 옮기는 요청이 도는 중(저장·날짜 변경 요청과 같이 다른 동작을 막음)
  const [dragMoving, setDragMoving] = useState(false);
  const data = state.kind === 'ready' ? state.data : undefined;
  const ready = data !== undefined;
  // 화면 상태가 바뀌어(로딩·오류·번치 없음) 창이 의미를 잃으면 모두 닫음
  useEffect(() => {
    if (!ready) openOverlay.closeAll();
  }, [ready, openOverlay]);
  const photos = data?.photos;
  // 다른 번치의 필터거나 그 멤버가 목록에 없으면(나감 등) 「전체」
  const memberId =
    data &&
    memberFilter?.bunchId === data.bunch.id &&
    data.members.some((member) => member.id === memberFilter.memberId)
      ? memberFilter.memberId
      : ALL_MEMBERS;
  const selectMember = (id: string) => {
    if (!data) return;
    const next = { bunchId: data.bunch.id, memberId: id };
    setMemberFilter(next);
    writeHistoryMemberFilter(next);
  };

  // 사진을 지우면 눌렀던 메뉴·선택 칸이 사라지므로 화면 제목으로 초점을 옮김(web-interface-guidelines 「같은 화면에서 항목이 사라지면」, 확인 창이 닫힌 뒤)
  const headingRef = useRef<HTMLHeadingElement>(null);
  // 사진 상세에서 돌아오면 보던 위치로 복원(맨 위로 튀면 돌아오는 hero 사진이 화면 밖 칸으로 날아감)
  useScrollInHistory(headingRef, ready);
  useHoldScrollOnLeave(headingRef, ready);
  const focusTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(focusTimer.current), []);
  const focusHeading = () => {
    clearTimeout(focusTimer.current);
    focusTimer.current = setTimeout(
      () => headingRef.current?.focus({ preventScroll: true }),
      DIALOG_CLOSE_MS,
    );
  };

  const flow = usePhotoSelectionFlow({ data, actions, onCreateBundle, onDeleted: focusHeading });
  const { selecting, selection } = flow;
  const busy = flow.busy || dragMoving;

  const { sections, undated } = splitPhotos(
    photos ? filterByMember(photos, memberId) : [],
    currentYear,
  );

  const selectedCounts = selecting && photos ? countSelectedByMember(selection, photos) : undefined;

  const handleToggle = (photoId: string) => {
    flow.toggle(photoId);
    // 고른 사진이 없어지면 「⋯」가 꺼지므로 열려 있던 메뉴도 닫음
    if (selection.length === 1 && selection[0] === photoId) menu.close();
  };
  const handleCancel = () => {
    flow.stop();
    menu.hide();
  };
  // 사진함이 가득 차면 시트를 열지 않고 토스트로만 알림(명세 3.2.1)
  const openUpload = () => {
    if ((photos?.length ?? 0) >= MAX_PHOTOS_IN_BOX) {
      toast(PHOTO_BOX_MESSAGES.photoBoxFull);
      return;
    }
    openOverlay((rootProps, close) => {
      const select = (source: 'album' | 'camera') => {
        close();
        onUpload?.(source);
      };
      return (
        <PhotoUploadSheet
          {...rootProps}
          title={PHOTO_BOX_MESSAGES.uploadSheetTitle(data?.bunch.name ?? '')}
          onSelectAlbum={() => select('album')}
          onTakePhoto={() => select('camera')}
        />
      );
    });
  };
  // 선택 모드면 메뉴(저장·날짜 변경 중에는 무시), 아니면 사진 올리기
  const floatingAction = selecting ? (busy ? undefined : menu.toggle) : openUpload;
  // iOS 26 이상 쉘은 「+」·「⋯」를 네이티브 Liquid Glass로 그리고 웹 버튼은 그리지 않음(목록 화면에서만)
  const showWebFloatingButton = useNativeFloatingButton({
    tab: 'photos',
    icon: selecting ? 'more' : 'add',
    label: selecting ? '메뉴 열기' : '사진 올리기',
    // 저장·날짜 변경·끌기 이동 중에도 누를 수 없음으로 알림(웹 버튼의 aria-disabled에 해당, VoiceOver 초점은 남음)
    disabled: selecting && (selection.length === 0 || busy),
    expanded: selecting ? menu.open : undefined,
    // 저장 중 화면 전체 dim(PageLoading) 위로 네이티브 버튼이 뜨지 않게
    hidden: !ready || flow.saving,
    onPress: floatingAction,
  });

  if (state.kind === 'loading') return <PhotoBoxSkeleton />;
  if (state.kind === 'error') return <PhotoBoxError onRetry={onRetry} />;
  if (state.kind === 'no-bunch') {
    return (
      <PageShell>
        <h1 className="sr-only">사진함</h1>
        <NoBunch />
      </PageShell>
    );
  }

  const { bunch, members } = state.data;
  // 남은 사진을 받는 중이거나 받다 실패했으면 비었다고 단정할 수 없음(선택한 멤버의 사진이 받지 못한 쪽에 있을 수 있음)
  const noVisiblePhotos = sections.length === 0 && undated.length === 0;
  const isEmpty = noVisiblePhotos && state.data.more === undefined;

  let statusMessage = '';
  if (flow.saving) statusMessage = PHOTO_BOX_MESSAGES.saving;
  else if (selecting) statusMessage = PHOTO_BOX_MESSAGES.selectionStatus(selection.length);
  return (
    <PageShell
      // 사진 격자가 화면을 채워 스크롤바를 그리지 않음(피드와 같음, #583 QA)
      hideScrollbar
      onRefresh={onRefresh}
      refreshDisabled={selecting || busy}
      header={
        <PhotoBoxHeader
          bunch={bunch}
          onBunchClick={onBunchClick}
          switcherOpen={switcherOpen}
          selecting={selecting}
          onSelectClick={flow.start}
          // 고를 사진이 보이지 않으면 남은 사진을 받는 중·실패여도 비활성(헤더의 「보이는 목록 0장」)
          selectDisabled={noVisiblePhotos}
          onCancelClick={handleCancel}
        />
      }
      // 「+」(선택 모드에서는 「⋯」)는 스크롤과 상관없이 고정: 본문 바로 아래의 높이 0 영역에 겹쳐 배치
      bottom={
        <div className="relative h-0">
          {/* 탭 막대를 숨긴 화면에서 토스트를 플로팅 버튼(웹·네이티브) 위에 띄우는 앵커 */}
          <FloatingButtonToastAnchor className="right-s8 bottom-[calc(var(--main-tab-bar-height)+var(--main-tab-bar-float-gap))]" />
          {selecting && menu.mounted ? (
            // 메뉴는 「⋯」 위 10px, 오른쪽 정렬(Figma 사진함_17): 「⋯」 높이 3.25rem + 간격 0.625rem
            <div className="right-s8 absolute bottom-[calc(var(--main-tab-bar-height)+var(--main-tab-bar-float-gap)+3.875rem)] z-20">
              <PhotoSelectionMenu
                open={menu.open}
                onClose={menu.close}
                onExited={menu.exited}
                onSelect={flow.handleMenuAction}
                // 네이티브 버튼이면 돌아갈 웹 버튼이 없어 닫을 때 초점을 화면 제목으로
                triggerRef={showWebFloatingButton ? menuTriggerRef : headingRef}
              />
            </div>
          ) : null}
          {showWebFloatingButton ? (
            <FloatingButton
              ref={menuTriggerRef}
              icon={selecting ? 'more' : 'add'}
              aria-label={selecting ? '메뉴 열기' : '사진 올리기'}
              {...buttonName(selecting ? 'photo_menu_open' : 'photo_upload_fab')}
              aria-haspopup={selecting ? 'menu' : undefined}
              aria-expanded={selecting ? menu.open : undefined}
              disabled={selecting && selection.length === 0}
              // 저장·날짜 변경 중에는 포커스를 잃지 않도록 disabled 대신 aria-disabled를 쓰고 누름만 무시
              aria-disabled={selecting && busy ? true : undefined}
              onClick={floatingAction}
              // 선택 모드에서 탭 바가 숨으면 탭 바 숨김과 비슷하게 200ms ease-out으로 내려감(아이콘은 FloatingButton이 크로스페이드)
              className="right-s8 absolute bottom-[calc(var(--main-tab-bar-height)+var(--main-tab-bar-float-gap))] z-10 motion-safe:transition-[bottom] motion-safe:duration-200 motion-safe:ease-out"
            />
          ) : null}
        </div>
      }
    >
      <h1 ref={headingRef} tabIndex={-1} className="sr-only">
        사진함
      </h1>
      {selecting ? <HideMainTabBar /> : null}
      {/* 선택 모드 진입·선택 개수·저장 중 상태를 알리는 live region(항상 마운트해 문구만 바꿈) */}
      <p role="status" className="sr-only">
        {statusMessage}
      </p>
      {/* 저장하는 동안은 화면 전체를 dim으로 덮고 가운데에 로딩(Figma 사진함_12). 삭제는 기다리지 않아 덮지 않음 */}
      {flow.saving ? <PageLoading /> : null}
      <PhotoSelectionProvider value={{ active: selecting, selection, onToggle: handleToggle }}>
        {/* 저장·날짜 변경 요청이 도는 동안은 필터·사진을 inert로 막아 키보드·스크린 리더도 건드리지 못하게 함(전체 로딩이 덮는 동안은 헤더 「취소」도 눌리지 않음, 요청은 취소할 수 없어 로딩이 끝나길 기다림) */}
        <PhotoDragSelect
          className="flex min-h-full flex-col"
          inert={busy}
          yieldToLongPressMs={LONG_PRESS_MS}
        >
          <MemberFilter
            members={members}
            selectedId={memberId}
            onSelect={selectMember}
            selectedCounts={selectedCounts}
          />
          <PhotoUploadStatus status={uploadStatus} bunchName={bunch.name} />
          <MemberFilterContext value={memberId}>
            <PhotoDragArea
              sections={sections}
              undated={undated}
              viewer={state.data.viewer}
              actions={actions}
              enabled={selecting && !flow.busy}
              onMovingChange={setDragMoving}
            />
          </MemberFilterContext>
          {isEmpty ? (
            <PhotoBoxEmpty reason={memberId === ALL_MEMBERS ? 'bunch' : 'member'} />
          ) : null}
          <PhotoBoxMore state={state.data.more} onRetry={onLoadMore ?? noop} />
        </PhotoDragSelect>
      </PhotoSelectionProvider>
    </PageShell>
  );
}
