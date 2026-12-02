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
import { TEMPORARY_ERROR } from '@/lib/messages';
import type { SuspensionTab } from '../../model';
import { bunchDetailModel, memberDetailModel } from '../../lib/detailModel';
import { SuspensionDetailView } from './SuspensionDetailView';
import { SuspensionReportsView } from './SuspensionReportsView';

type View = 'detail' | 'reports';

// 패널 안 화면 바꾸기 모션(2026-12-01 사용자 결정): 250ms, 바텀시트와 같은 감속 곡선. 처음 열 때는 Drawer 자체 모션만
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
 * 해제에 성공하면 확인창과 Drawer를 닫음, 닫히면(모션이 끝나면) 화면을 처음으로 되돌림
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
  const isError = target?.tab === 'bunches' ? bunchQuery.isError : memberQuery.isError;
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
        if (isApiError(error) && error.status === 409 && error.code === 'ADMIN_002')
          setConfirmOpen(false);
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
            title={model?.reportsTitle ?? '신고 내역'}
            back={{ label: '상세로', onClick: () => goTo('detail') }}
            close={{ label: '닫기' }}
            className={viewMotion}
          />
        )}
        {/* 오른쪽에서 밀려 들어오는 동안 가로 스크롤바가 잠깐 생기지 않게 */}
        <Drawer.Body className="overflow-x-clip">
          {/* 화면이 바뀌면 내용을 새로 그려 모션을 다시 재생 */}
          <div key={view} className={viewMotion}>
            {model === undefined && isError ? (
              <p className="typography-body-3-regular text-text-tertiary">{TEMPORARY_ERROR}</p>
            ) : model === undefined ? (
              <DetailSkeleton />
            ) : view === 'detail' ? (
              <SuspensionDetailView model={model} onShowReports={() => goTo('reports')} />
            ) : (
              target && <SuspensionReportsView model={model} subject={target.tab} id={target.id} />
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
