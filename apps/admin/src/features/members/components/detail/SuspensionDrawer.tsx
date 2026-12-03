import { isApiError } from '@app/api-core';
import { Button, ConfirmDialog, Skeleton } from '@app/design-system';
import { Drawer } from '@app/design-system/admin';
import { useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import {
  bunchDetailQueryOptions,
  memberDetailQueryOptions,
  useUnsuspendBunchMutation,
  useUnsuspendMemberMutation,
} from '@/api/suspensions/queries';
import { ErrorRetry } from '@/components/common/ErrorRetry';
import { useRetryState } from '@/hooks/useRetryState';
import { isAlreadyHandled } from '@/lib/apiErrors';
import type { SuspensionTab } from '../../model';
import { bunchDetailModel, memberDetailModel } from '../../lib/detailModel';
import { SuspensionDetailView } from './SuspensionDetailView';
import { SuspensionReportsView } from './SuspensionReportsView';

type View = 'detail' | 'reports';

// 패널 안 화면 전환 모션: 250ms, 바텀시트와 같은 감속 곡선. 처음 열 때는 Drawer 자체 모션만
const VIEW_MOTION = {
  forward:
    'motion-safe:animate-[drawer-view-forward_250ms_cubic-bezier(0,0,0.35,1)] motion-reduce:animate-[drawer-view-fade_250ms_ease-out]',
  back: 'motion-safe:animate-[drawer-view-back_250ms_cubic-bezier(0,0,0.35,1)] motion-reduce:animate-[drawer-view-fade_250ms_ease-out]',
} as const;

const DetailSkeleton = () => (
  <div className="gap-s13 flex flex-col" aria-hidden="true">
    <div className="gap-s5 flex items-center">
      <Skeleton shape="round" className="size-16" />
      <div className="gap-s2 flex flex-col">
        <Skeleton className="h-6.5 w-24" />
        <Skeleton className="h-4.5 w-40" />
      </div>
    </div>
    <Skeleton className="rounded-r4 h-28 w-full" />
    <Skeleton className="rounded-r4 h-24 w-full" />
    <Skeleton className="rounded-r4 h-16 w-full" />
  </div>
);

/** 상세를 열 대상(회원 탭이면 회원, 번치 탭이면 번치). view가 reports면 신고 내역부터(신고 상세 누적 신고에서 옴) */
export type SuspensionTarget = { tab: SuspensionTab; id: string; view?: 'reports' | undefined };

export type SuspensionDrawerProps = {
  target: SuspensionTarget | null;
  open: boolean;
  onOpenChange: (_open: boolean) => void;
  /** 닫힌 뒤 초점 자리(해제로 연 행이 목록에서 빠질 수 있어 호출자가 고름) */
  finalFocus?: (() => HTMLElement | null | undefined) | undefined;
};

/**
 * 회원·번치 상세 Drawer(화면설계서 6-2·6-5·6-7): 상세 ↔ 신고 내역 전환, 정지 중이면 하단 해제 버튼과 확인창(6-3·6-6)
 * 해제 성공 시 확인창과 Drawer를 닫고, 닫힘 모션이 끝나면 첫 화면으로 되돌림
 */
export function SuspensionDrawer({
  target,
  open,
  onOpenChange,
  finalFocus,
}: SuspensionDrawerProps) {
  const [view, setView] = useState<View>(target?.view ?? 'detail');
  const [direction, setDirection] = useState<keyof typeof VIEW_MOTION | null>(null);
  // 대상이 바뀌면 그 대상이 정한 첫 화면으로(렌더 중 값 맞추기, 같은 대상을 다시 눌러도 새 객체라 처음부터)
  const [syncedTarget, setSyncedTarget] = useState(target);
  if (target !== syncedTarget) {
    setSyncedTarget(target);
    setView(target?.view ?? 'detail');
    setDirection(null);
  }
  const [confirmOpen, setConfirmOpen] = useState(false);
  // 해제 뒤 상세를 다시 받는 사이 문구가 사라져도 확인창이 닫힘 모션을 끝낼 수 있게 열 때의 문구를 기억
  const [confirmText, setConfirmText] = useState<{ title: string; description: string } | null>(
    null,
  );
  const goTo = (next: View) => {
    setDirection(next === 'reports' ? 'forward' : 'back');
    setView(next);
  };
  const viewMotion = direction ? VIEW_MOTION[direction] : undefined;

  const memberQuery = useQuery(
    memberDetailQueryOptions(target?.tab === 'members' ? target.id : null),
  );
  const bunchQuery = useQuery(
    bunchDetailQueryOptions(target?.tab === 'bunches' ? target.id : null),
  );
  const detailQuery = target?.tab === 'bunches' ? bunchQuery : memberQuery;
  const isError = detailQuery.isError;
  const retry = useRetryState({
    queryKey: `${target?.tab ?? ''}|${target?.id ?? ''}`,
    isError,
    hasData: detailQuery.data !== undefined,
    error: detailQuery.error,
  });
  // 번치 상세 404는 토스트가 없어(quietNotFound) 안내가 나타날 때 읽음. 다시 받는 동안에도 마지막 실패로 판단(역할이 바뀌지 않게)
  // 회원 상세 404는 토스트가 떠서 글자만(두 번 읽히지 않게)
  const notFound =
    target?.tab === 'bunches' && isApiError(retry.lastError) && retry.lastError.status === 404;
  // 신고 상세 「외 N건 더보기」로 온 정지 이력 없는 번치는 상세가 없음(404). 신고 내역만 보이고 「상세로」는 숨김
  // 목록에서 연 번치의 404는 이 경우가 아니라 일반 실패 안내
  const noDetail =
    target?.tab === 'bunches' &&
    target.view === 'reports' &&
    bunchQuery.data === undefined &&
    isApiError(bunchQuery.error) &&
    bunchQuery.error.status === 404;
  const model =
    target?.tab === 'bunches'
      ? bunchQuery.data && bunchDetailModel(bunchQuery.data)
      : memberQuery.data && memberDetailModel(memberQuery.data);

  const unsuspendMember = useUnsuspendMemberMutation();
  const unsuspendBunch = useUnsuspendBunchMutation();
  const unsuspending = unsuspendMember.isPending || unsuspendBunch.isPending;
  // 같은 틱의 두 번째 클릭 방지(isPending 반영 전)
  const requestingRef = useRef(false);
  // 해제에 성공하면 확인창이 다 닫힌 뒤 Drawer를 닫음(두 대화상자가 같은 틱에 닫히면 초점 복원 순서가 정해지지 않음)
  const closeAfterConfirmRef = useRef(false);

  const confirmUnsuspend = () => {
    if (target === null || requestingRef.current) return;
    requestingRef.current = true;
    const mutation = target.tab === 'bunches' ? unsuspendBunch : unsuspendMember;
    mutation.mutate(target.id, {
      onSuccess: () => {
        closeAfterConfirmRef.current = true;
        setConfirmOpen(false);
      },
      // 이미 해제된 대상(409 ADMIN_002)이면 확인창만 닫음. 다시 받은 상세에는 해제 버튼이 없어 반복 요청을 막음(안내는 공통 토스트)
      onError: (error) => {
        if (isAlreadyHandled(error)) setConfirmOpen(false);
      },
      onSettled: () => {
        requestingRef.current = false;
      },
    });
  };

  return (
    <Drawer.Root
      open={open}
      onOpenChange={onOpenChange}
      onOpenChangeComplete={(next) => {
        if (next) return;
        setView('detail');
        setDirection(null);
      }}
    >
      <Drawer.Content finalFocus={finalFocus}>
        {view === 'detail' ? (
          <Drawer.Header
            key="detail"
            title={model?.title ?? '상세'}
            close={{ label: '닫기' }}
            className={viewMotion}
          />
        ) : (
          <Drawer.Header
            key="reports"
            title={
              model?.reportsTitle ?? (target?.tab === 'bunches' ? '번들 신고 내역' : '신고 내역')
            }
            // 상세를 받은 뒤에만 돌아갈 수 있음(받는 중이나 404면 숨김, 정지 이력 없는 번치는 상세가 없음)
            back={model ? { label: '상세로', onClick: () => goTo('detail') } : undefined}
            close={{ label: '닫기' }}
            className={viewMotion}
          />
        )}
        {/* 오른쪽에서 밀려 들어오는 동안 가로 스크롤바가 잠깐 생기지 않게 */}
        <Drawer.Body className="overflow-x-clip">
          {/* 화면이 바뀌면 내용을 새로 그려 모션을 다시 재생 */}
          <div key={view} className={viewMotion}>
            {noDetail && view === 'reports' ? (
              // 정지 이력이 없는 번치는 상세가 없어도 신고 내역은 열림(신고 상세 누적 신고에서 옴). 머리말은 응답의 번치 요약
              <SuspensionReportsView subject="bunches" id={target?.id ?? ''} />
            ) : model === undefined && retry.showRetry ? (
              <ErrorRetry
                speech={notFound ? 'alert' : 'text'}
                onRetry={() => retry.retry(detailQuery.refetch)}
                retrying={retry.retrying}
                busyText="상세를 불러오는 중"
              />
            ) : model === undefined ? (
              <DetailSkeleton />
            ) : view === 'detail' ? (
              <SuspensionDetailView model={model} onShowReports={() => goTo('reports')} />
            ) : (
              target && <SuspensionReportsView header={model} subject={target.tab} id={target.id} />
            )}
          </div>
        </Drawer.Body>
        {view === 'detail' && model?.unsuspend ? (
          <Drawer.Footer>
            <Button
              className="flex-1"
              onClick={() => {
                if (!model.unsuspend) return;
                closeAfterConfirmRef.current = false;
                setConfirmText({
                  title: model.unsuspend.title,
                  description: model.unsuspend.description,
                });
                setConfirmOpen(true);
              }}
            >
              {model.unsuspend.button}
            </Button>
          </Drawer.Footer>
        ) : null}
        {/* 패널 안에 둬야 Base UI가 포개진 대화상자로 다룸(초점 가두기·바깥 패널 비활성) */}
        {confirmText ? (
          <ConfirmDialog
            open={confirmOpen}
            // 요청 중에는 취소·Esc로 닫지 않음(성공 뒤 닫힘 순서가 어긋나 Drawer가 남거나 다음 취소에 함께 닫힘)
            onOpenChange={(next) => {
              if (!next && (unsuspending || requestingRef.current)) return;
              setConfirmOpen(next);
            }}
            onOpenChangeComplete={(next) => {
              if (next) return;
              setConfirmText(null);
              if (!closeAfterConfirmRef.current) return;
              closeAfterConfirmRef.current = false;
              onOpenChange(false);
            }}
            title={confirmText.title}
            description={confirmText.description}
            cancelLabel="취소"
            confirmLabel="해제하기"
            confirmDisabled={unsuspending}
            cancelDisabled={unsuspending}
            onConfirm={confirmUnsuspend}
            // Drawer 안에 포개 열어도 뒤 화면(Drawer 포함)을 딤 처리, Figma 6-3은 Drawer 아래·위 모두 Overlay/overlay-scrim
            backdropWhenNested
            backdropClassName="bg-overlay-scrim"
          />
        ) : null}
      </Drawer.Content>
    </Drawer.Root>
  );
}
