import { Button, ColorBadge, Dialog, Skeleton, TextButton } from '@app/design-system';
import { Drawer } from '@app/design-system/admin';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useRef, useState } from 'react';
import { spotDetailQueryOptions, useStopSpotMutation } from '@/api/spots/queries';
import { ErrorRetry } from '@/components/common/ErrorRetry';
import { useRetryState } from '@/hooks/useRetryState';
import { isSpotNotStoppable } from '@/lib/apiErrors';
import { spotCode } from '../../lib/spotText';
import { useSpotsListState } from '../../listReturn';
import { SPOT_STATUS_COLOR, SPOT_TAB_LABEL } from '../../model';
import { SpotDetailView } from './SpotDetailView';

const DetailSkeleton = () => (
  <div className="gap-s13 flex flex-col" aria-hidden="true">
    <Skeleton className="rounded-r4 h-35 w-full" />
    <Skeleton className="rounded-r4 h-56 w-full" />
    <Skeleton className="rounded-r4 h-24 w-full" />
  </div>
);

const STOP_CONFIRM = {
  title: '노출을 중지할까요?',
  description:
    "중지하면 피드에서 바로 사라지고 '종료' 탭으로 옮겨져요. 이미 콕한 번치의 장소는 그대로 남아요.",
} as const;

export type SpotDrawerProps = {
  spotId: string | null;
  open: boolean;
  onOpenChange: (_open: boolean) => void;
  /** 닫힌 뒤 초점 자리(노출 중지로 연 행이 지금 탭 목록에서 빠질 수 있어 호출자가 고름) */
  finalFocus?: (() => HTMLElement | null | undefined) | undefined;
};

/**
 * 번치 스팟 상세 Drawer(기능명세 9.4.13): 스팟 정보·성과·등록 정보·변경 이력, 노출 중지(9.4.14)
 * 「수정하기」는 수정 화면(/spots/$spotId/edit)으로 이동
 */
export function SpotDrawer({ spotId, open, onOpenChange, finalFocus }: SpotDrawerProps) {
  const {
    data: spot,
    isError,
    refetch,
  } = useQuery({ ...spotDetailQueryOptions(spotId), enabled: open });
  const retry = useRetryState({ isError, hasData: spot !== undefined, queryKey: spotId ?? '' });
  const navigate = useNavigate();
  const listState = useSpotsListState();
  const stopMutation = useStopSpotMutation();
  const pending = stopMutation.isPending;
  const [confirmOpen, setConfirmOpen] = useState(false);
  // 같은 틱의 두 번째 클릭 방지(isPending 반영 전)
  const requestingRef = useRef(false);
  // 중지에 성공하면 중지 버튼이 사라지므로 확인창이 다 닫힌 뒤 「성과」 제목으로 초점
  const performanceTitleRef = useRef<HTMLHeadingElement>(null);
  const focusAfterStopRef = useRef(false);
  // 기간 상태를 렌더 시점 현재 시각으로 계산(develop의 기존 동작 유지, ESLint에서는 걸리지 않던 oxlint react/purity 판정)
  // oxlint-disable-next-line react/purity
  const now = new Date();

  // 종료(기간 만료·중지)는 중지할 수 없음(기능명세 9.4.13 로직 4). 임시 저장은 상세를 열지 않음
  const stoppable = spot?.status === 'active' || spot?.status === 'scheduled';

  const runStop = () => {
    if (spotId === null || requestingRef.current) return;
    requestingRef.current = true;
    stopMutation.mutate(spotId, {
      onSuccess: () => {
        focusAfterStopRef.current = true;
        setConfirmOpen(false);
      },
      // 이미 종료된 스팟(409 ADMIN_003)이면 확인창을 닫음. 다시 받은 상세에는 중지 버튼이 없어
      // 성공과 같이 「성과」 제목으로 초점을 옮김(안내는 공통 토스트)
      onError: (error) => {
        if (!isSpotNotStoppable(error)) return;
        focusAfterStopRef.current = true;
        setConfirmOpen(false);
      },
      onSettled: () => {
        requestingRef.current = false;
      },
    });
  };

  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange}>
      <Drawer.Content finalFocus={finalFocus}>
        <Drawer.Header
          title={spot?.name ?? '번치 스팟 상세'}
          code={spotId ? spotCode(spotId) : undefined}
          badge={
            spot ? (
              <ColorBadge variant="weak" color={SPOT_STATUS_COLOR[spot.status]}>
                {SPOT_TAB_LABEL[spot.status]}
              </ColorBadge>
            ) : undefined
          }
          close={{ label: '닫기' }}
        />
        {/* 다른 관리 상세와 같게 가로 넘침은 자름 */}
        <Drawer.Body className="overflow-x-clip">
          {retry.showRetry ? (
            // 실패 토스트가 알려 글자만
            <ErrorRetry
              onRetry={() => retry.retry(refetch)}
              retrying={retry.retrying}
              busyText="번치 스팟 상세를 불러오는 중"
            />
          ) : spot === undefined ? (
            <>
              <p role="status" className="sr-only">
                번치 스팟 상세를 불러오는 중
              </p>
              <DetailSkeleton />
            </>
          ) : (
            <SpotDetailView spot={spot} now={now} performanceTitleRef={performanceTitleRef} />
          )}
        </Drawer.Body>
        {/* 종료된 스팟은 「노출 중지하기」·「수정하기」를 모두 보여주지 않음(기능명세 9.4.13 로직 4, 중지한 스팟은 다시 노출할 수 없음 9.4.14 로직 2) */}
        {spot && stoppable ? (
          <Drawer.Footer>
            <TextButton
              variant="warning"
              className="w-50"
              disabled={pending}
              onClick={() => setConfirmOpen(true)}
            >
              노출 중지하기
            </TextButton>
            {/* 등록 화면과 같은 폼에 기존 값을 채워 엶(기능명세 9.4.13 상세 동작 3) */}
            <Button
              className="flex-1"
              disabled={pending}
              onClick={() =>
                void navigate({
                  to: '/spots/$spotId/edit',
                  params: { spotId: spot.id },
                  state: listState,
                })
              }
            >
              수정하기
            </Button>
          </Drawer.Footer>
        ) : null}
        {/* 패널 안에 둬야 Base UI가 포개진 대화상자로 다룸(초점 가두기·바깥 패널 비활성) */}
        <Dialog.Root
          open={confirmOpen}
          onOpenChange={(next) => {
            // 요청 중에는 취소·Esc로 닫지 않음
            if (!next && (pending || requestingRef.current)) return;
            setConfirmOpen(next);
          }}
          onOpenChangeComplete={(next) => {
            if (next || !focusAfterStopRef.current) return;
            focusAfterStopRef.current = false;
            performanceTitleRef.current?.focus();
          }}
        >
          <Dialog.Content backdropWhenNested backdropClassName="bg-overlay-scrim">
            <Dialog.Title>{STOP_CONFIRM.title}</Dialog.Title>
            <Dialog.Description>{STOP_CONFIRM.description}</Dialog.Description>
            <Dialog.Footer>
              {/* 확인이 빨강(warning)이라 취소는 흰 바탕·테두리(Figma 8377:126554) */}
              <Dialog.Cancel variant="tertiary" disabled={pending}>
                취소
              </Dialog.Cancel>
              <Dialog.Confirm variant="warning" disabled={pending} onClick={runStop}>
                중지하기
              </Dialog.Confirm>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Root>
      </Drawer.Content>
    </Drawer.Root>
  );
}
