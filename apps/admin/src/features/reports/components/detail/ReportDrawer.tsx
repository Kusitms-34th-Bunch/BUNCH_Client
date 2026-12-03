import { Button, ColorBadge, Dialog, Skeleton } from '@app/design-system';
import { Drawer } from '@app/design-system/admin';
import { useEffect, useRef, useState } from 'react';
import {
  useProcessReportMutation,
  useRefreshReportLists,
  useReportDetail,
  useUnhideReportMutation,
} from '@/api/reports/queries';
import { AutoClosedError, type ReportDetail } from '@/api/reports/types';
import { ErrorRetry } from '@/components/common/ErrorRetry';
import { useRetryState } from '@/hooks/useRetryState';
import { isAlreadyHandled } from '@/lib/apiErrors';
import { isMemoOverLimit } from '@/lib/memo';
import { REPORT_STATUS_COLOR, REPORT_STATUS_LABEL } from '@/lib/reportLabels';
import { EMPTY_PROCESS_DRAFT, MEMO_MAX_LENGTH, type ProcessDraft } from '../../lib/processDraft';
import {
  confirmText,
  detailTitle,
  needsConfirm,
  processButtonLabel,
  reportCode,
  type ConfirmText,
} from '../../lib/reportText';
import { ProcessSection } from './ProcessSection';
import { ReportDetailView } from './ReportDetailView';
import { ReportEntriesView } from './ReportEntriesView';

type View = 'detail' | 'reports';

// 패널 안 화면 바꾸기 모션(회원・번치 관리와 같음)
const VIEW_MOTION = {
  forward:
    'motion-safe:animate-[drawer-view-forward_250ms_cubic-bezier(0,0,0.35,1)] motion-reduce:animate-[drawer-view-fade_250ms_ease-out]',
  back: 'motion-safe:animate-[drawer-view-back_250ms_cubic-bezier(0,0,0.35,1)] motion-reduce:animate-[drawer-view-fade_250ms_ease-out]',
} as const;

const DetailSkeleton = () => (
  <div className="gap-s13 flex flex-col" aria-hidden="true">
    <Skeleton className="rounded-r4 h-40 w-full" />
    <Skeleton className="rounded-r4 h-24 w-full" />
    <Skeleton className="rounded-r4 h-48 w-full" />
  </div>
);

/** 처리할 수 있는 상태: 접수·검토 중이고 자동 조치되지 않음 */
const canProcess = (detail: ReportDetail) =>
  detail.autoClosed === null && (detail.status === 'received' || detail.status === 'reviewing');

const authorNameOf = (detail: ReportDetail) =>
  detail.target === 'comment' || detail.target === 'reply'
    ? (detail.reported.authorNickname ?? '탈퇴한 회원')
    : '';

export type ReportDrawerProps = {
  reportId: string | null;
  open: boolean;
  onOpenChange: (_open: boolean) => void;
  /** 닫힌 뒤 초점 자리(처리로 연 행이 지금 탭 목록에서 빠질 수 있어 호출자가 고름) */
  finalFocus?: (() => HTMLElement | null | undefined) | undefined;
};

/**
 * 신고 상세 Drawer(기능명세 9.3.4~9.3.13): 상세 ↔ 신고 내역 전환, 신고 처리, 숨김 해제
 * 번들 삭제·번치/회원 이용 정지는 확인창을 거치고(9.3.7·9.3.18·9.3.19), 이용 정지 성공 시 Drawer도 닫음
 */
export function ReportDrawer({ reportId, open, onOpenChange, finalFocus }: ReportDrawerProps) {
  const [view, setView] = useState<View>('detail');
  const [direction, setDirection] = useState<keyof typeof VIEW_MOTION | null>(null);
  const [draft, setDraft] = useState<ProcessDraft>(EMPTY_PROCESS_DRAFT);
  const [confirmOpen, setConfirmOpen] = useState(false);
  // 요청이 끝난 시점에 확인창이 열려 있었는지(클릭할 때의 값이 아니라)
  const confirmOpenRef = useRef(false);
  const changeConfirmOpen = (next: boolean) => {
    confirmOpenRef.current = next;
    setConfirmOpen(next);
  };
  // 처리 뒤 상세를 다시 받는 사이 문구가 바뀌어도 확인창이 닫힘 모션을 끝낼 수 있게 열 때의 문구를 기억
  const [confirm, setConfirm] = useState<ConfirmText | null>(null);
  const closeAfterConfirmRef = useRef(false);
  // 같은 틱의 두 번째 클릭 방지(isPending 반영 전)
  const requestingRef = useRef(false);
  // 처리·숨김 해제 뒤 누른 버튼(처리 영역·하단 버튼)이 사라지면 초점을 「처리 이력」 제목으로(새 이력이 그 아래 생김)
  const historyTitleRef = useRef<HTMLHeadingElement>(null);
  const focusAfterConfirmRef = useRef(false);
  // Drawer를 닫은 뒤에 요청이 끝났으면 닫힌 뒤 초점 복귀(finalFocus)를 덮어쓰지 않게 열려 있을 때만
  const openRef = useRef(open);
  useEffect(() => {
    openRef.current = open;
  }, [open]);
  const focusHistory = () =>
    setTimeout(() => {
      if (openRef.current) historyTitleRef.current?.focus();
    });
  const refreshLists = useRefreshReportLists();

  const goTo = (next: View) => {
    setDirection(next === 'reports' ? 'forward' : 'back');
    setView(next);
  };
  const viewMotion = direction ? VIEW_MOTION[direction] : undefined;

  const { data: detail, isError, refetch } = useReportDetail(reportId, open);
  const retry = useRetryState({
    isError,
    hasData: detail !== undefined,
    queryKey: reportId ?? '',
  });
  const processMutation = useProcessReportMutation();
  const unhideMutation = useUnhideReportMutation();
  const pending = processMutation.isPending || unhideMutation.isPending;

  const processable = detail !== undefined && canProcess(detail);
  const showUnhide = detail?.status === 'actioned' && detail.result === 'hidden';
  const ready = draft.action !== null && !isMemoOverLimit(draft.memo, MEMO_MAX_LENGTH) && !pending;

  const runProcess = () => {
    if (reportId === null || draft.action === null || requestingRef.current) return;
    requestingRef.current = true;
    const action = draft.action;
    const input =
      action === 'suspend'
        ? { action, period: draft.period, memo: draft.memo }
        : { action, memo: draft.memo };
    // 처리 영역이 사라진 뒤 초점 자리. 확인창이 있으면 다 닫힌 뒤, 없으면 다시 그린 뒤
    const afterDone = () => {
      if (confirmOpenRef.current) focusAfterConfirmRef.current = true;
      else focusHistory();
      changeConfirmOpen(false);
    };
    processMutation.mutate(
      { id: reportId, input },
      {
        onSuccess: () => {
          setDraft(EMPTY_PROCESS_DRAFT);
          // 이용 정지는 성공하면 Drawer를 닫음(9.3.18·9.3.19 상세 동작 5), 확인창이 있으면 다 닫힌 뒤
          if (action === 'suspend') {
            if (confirmOpenRef.current) closeAfterConfirmRef.current = true;
            else onOpenChange(false);
            changeConfirmOpen(false);
            return;
          }
          afterDone();
        },
        onError: (error) => {
          // 보는 사이 자동 조치됐으면 확인창을 닫고 삭제됨 상태로 다시 그림(9.3.3 예외). 그 밖의 실패는 확인창 유지
          // 실패 안내 토스트는 mutation의 meta.errorMessage로 공통 처리(src/providers/queryClient.ts)
          if (error instanceof AutoClosedError) {
            setDraft(EMPTY_PROCESS_DRAFT);
            afterDone();
            return;
          }
          // 다른 관리자가 먼저 처리했거나 이미 정지 중(409 ADMIN_002)이면 확인창만 닫음(다시 받은 상세엔 처리 영역 없음)
          if (isAlreadyHandled(error)) {
            changeConfirmOpen(false);
          }
        },
        onSettled: () => {
          requestingRef.current = false;
        },
      },
    );
  };

  return (
    <Drawer.Root
      open={open}
      onOpenChange={onOpenChange}
      onOpenChangeComplete={(next) => {
        if (next) return;
        setView('detail');
        setDirection(null);
        setDraft(EMPTY_PROCESS_DRAFT);
        refreshLists();
      }}
    >
      <Drawer.Content finalFocus={finalFocus}>
        {view === 'detail' ? (
          <Drawer.Header
            key="detail"
            title={detail ? detailTitle(detail) : '신고 상세'}
            code={reportId ? reportCode(reportId) : undefined}
            badge={
              detail ? (
                <ColorBadge variant="weak" color={REPORT_STATUS_COLOR[detail.status]}>
                  {REPORT_STATUS_LABEL[detail.status]}
                </ColorBadge>
              ) : undefined
            }
            close={{ label: '닫기' }}
            className={viewMotion}
          />
        ) : (
          <Drawer.Header
            key="reports"
            title="신고 내역"
            back={{ label: '신고 상세로', onClick: () => goTo('detail') }}
            close={{ label: '닫기' }}
            className={viewMotion}
          />
        )}
        {/* 오른쪽에서 밀려 들어오는 동안 가로 스크롤바가 잠깐 생기지 않게 */}
        <Drawer.Body className="overflow-x-clip">
          <div key={view} className={viewMotion}>
            {retry.showRetry ? (
              // 실패 토스트가 알려 글자만
              <ErrorRetry
                onRetry={() => retry.retry(refetch)}
                retrying={retry.retrying}
                busyText="신고 상세를 불러오는 중"
              />
            ) : detail === undefined ? (
              <DetailSkeleton />
            ) : view === 'detail' ? (
              <ReportDetailView
                detail={detail}
                onShowReports={() => goTo('reports')}
                historyTitleRef={historyTitleRef}
                process={
                  processable ? (
                    <ProcessSection detail={detail} draft={draft} onChange={setDraft} />
                  ) : null
                }
              />
            ) : (
              <ReportEntriesView detail={detail} />
            )}
          </div>
        </Drawer.Body>
        {view === 'detail' && detail && processable ? (
          <Drawer.Footer>
            <Button
              className="flex-1"
              disabled={!ready}
              onClick={() => {
                if (draft.action === null) return;
                if (needsConfirm(detail, draft.action)) {
                  setConfirm(confirmText(detail, draft.action, draft.period, authorNameOf(detail)));
                  changeConfirmOpen(true);
                  return;
                }
                runProcess();
              }}
            >
              {processButtonLabel(detail, draft.action, draft.period)}
            </Button>
          </Drawer.Footer>
        ) : null}
        {view === 'detail' && showUnhide && reportId ? (
          <Drawer.Footer>
            <Button
              className="flex-1"
              disabled={pending}
              onClick={() => {
                if (requestingRef.current) return;
                requestingRef.current = true;
                unhideMutation.mutate(reportId, {
                  onSuccess: focusHistory,
                  onSettled: () => {
                    requestingRef.current = false;
                  },
                });
              }}
            >
              숨김 해제
            </Button>
          </Drawer.Footer>
        ) : null}
        {/* 패널 안에 둬야 Base UI가 포개진 대화상자로 다룸. 딤은 Figma처럼 Drawer 위에도 한 장 더(Overlay/overlay-scrim) */}
        {confirm ? (
          <Dialog.Root
            open={confirmOpen}
            // 요청 중에는 취소·Esc로 닫지 않음(닫힌 뒤 성공하면 Drawer 닫기·초점 처리가 꼬임)
            onOpenChange={(next) => {
              if (!next && (pending || requestingRef.current)) return;
              changeConfirmOpen(next);
            }}
            onOpenChangeComplete={(next) => {
              if (next) return;
              setConfirm(null);
              if (focusAfterConfirmRef.current) {
                focusAfterConfirmRef.current = false;
                focusHistory();
              }
              if (!closeAfterConfirmRef.current) return;
              closeAfterConfirmRef.current = false;
              onOpenChange(false);
            }}
          >
            <Dialog.Content backdropWhenNested backdropClassName="bg-overlay-scrim">
              <Dialog.Title>{confirm.title}</Dialog.Title>
              <Dialog.Description>{confirm.description}</Dialog.Description>
              <Dialog.Footer>
                {/* 확인이 빨강(warning)이라 취소는 흰 바탕·테두리(번치 스팟 노출 중지와 같은 짝) */}
                <Dialog.Cancel variant="tertiary" disabled={pending}>
                  취소
                </Dialog.Cancel>
                <Dialog.Confirm variant="warning" disabled={pending} onClick={runProcess}>
                  {confirm.confirm}
                </Dialog.Confirm>
              </Dialog.Footer>
            </Dialog.Content>
          </Dialog.Root>
        ) : null}
      </Drawer.Content>
    </Drawer.Root>
  );
}
