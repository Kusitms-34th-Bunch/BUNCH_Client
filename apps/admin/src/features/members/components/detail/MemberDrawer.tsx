import { Button, Skeleton, toast } from '@app/design-system';
import { Drawer } from '@app/design-system/admin';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { TEMPORARY_ERROR } from '@/lib/messages';
import { suspendLabel } from '../../lib/memberText';
import { isMemoOverLimit } from '../../lib/memo';
import { MEMO_MAX_LENGTH } from '../../model';
import {
  memberDetailQueryOptions,
  useSuspendMemberMutation,
  useUnsuspendMemberMutation,
} from '../../queries/members';
import { MemberDetailView } from './MemberDetailView';
import { MemberReportsView } from './MemberReportsView';
import { SuspensionSection, type SuspensionDraft } from './SuspensionSection';

const EMPTY_DRAFT: SuspensionDraft = { period: null, reason: null, memo: '' };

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
    <Skeleton className="rounded-r4 h-40 w-full" />
  </div>
);

export type MemberDrawerProps = {
  memberId: string | null;
  /** 「조치」 탭에서 열면 조치 회원 상세(9.2.11) */
  actioned: boolean;
  open: boolean;
  onOpenChange: (_open: boolean) => void;
};

/**
 * 회원 상세 Drawer(기능명세 9.2.4·9.2.7·9.2.11): 상세 ↔ 신고 내역 전환, 하단 「N일 정지하기」 또는 「이용 정지 해제」
 * 닫히면(모션이 끝나면) 화면·입력값을 처음으로 되돌림
 */
export function MemberDrawer({ memberId, actioned, open, onOpenChange }: MemberDrawerProps) {
  const [view, setView] = useState<View>('detail');
  const [direction, setDirection] = useState<keyof typeof VIEW_MOTION | null>(null);
  const goTo = (next: View) => {
    setDirection(next === 'reports' ? 'forward' : 'back');
    setView(next);
  };
  const viewMotion = direction ? VIEW_MOTION[direction] : undefined;
  const [draft, setDraft] = useState<SuspensionDraft>(EMPTY_DRAFT);
  const { data: member, isError } = useQuery(memberDetailQueryOptions(memberId));
  const suspend = useSuspendMemberMutation();
  const unsuspend = useUnsuspendMemberMutation();
  // 같은 틱의 두 번째 클릭 방지(isPending 반영 전), 요청 중 다른 회원을 열어도 그 회원 입력은 지우지 않게 지금 회원 기억
  const requestingRef = useRef(false);
  const currentIdRef = useRef(memberId);
  useEffect(() => {
    currentIdRef.current = memberId;
  }, [memberId]);

  useEffect(() => {
    if (isError) toast(TEMPORARY_ERROR);
  }, [isError]);

  const withdrawn = member?.memberStatus === 'withdrawn';
  // 조치 탭 상세와 탈퇴 회원에는 이용 정지 설정 없음(9.2.8 예외, 9.2.11)
  const showSuspension = member !== undefined && !actioned && !withdrawn;
  const showUnsuspend = member !== undefined && actioned && member.suspension !== null;
  const canSuspend =
    draft.period !== null &&
    draft.reason !== null &&
    !isMemoOverLimit(draft.memo, MEMO_MAX_LENGTH) &&
    !suspend.isPending;

  return (
    <Drawer.Root
      open={open}
      onOpenChange={onOpenChange}
      onOpenChangeComplete={(next) => {
        if (next) return;
        setView('detail');
        setDirection(null);
        setDraft(EMPTY_DRAFT);
      }}
    >
      <Drawer.Content>
        {view === 'detail' ? (
          <Drawer.Header
            key="detail"
            title={member?.nickname ?? '회원 상세'}
            close={{ label: '닫기' }}
            className={viewMotion}
          />
        ) : (
          <Drawer.Header
            key="reports"
            title="신고 내역"
            back={{ label: '회원 상세로', onClick: () => goTo('detail') }}
            close={{ label: '닫기' }}
            className={viewMotion}
          />
        )}
        {/* 오른쪽에서 밀려 들어오는 동안 가로 스크롤바가 잠깐 생기지 않게 */}
        <Drawer.Body className="overflow-x-clip">
          {/* 화면이 바뀌면 내용을 새로 그려 모션을 다시 재생 */}
          <div key={view} className={viewMotion}>
            {member === undefined && isError ? (
              <p className="typography-body-3-regular text-text-tertiary">{TEMPORARY_ERROR}</p>
            ) : member === undefined ? (
              <DetailSkeleton />
            ) : view === 'detail' ? (
              <MemberDetailView
                member={member}
                onShowReports={() => goTo('reports')}
                suspension={
                  showSuspension ? <SuspensionSection draft={draft} onChange={setDraft} /> : null
                }
              />
            ) : (
              <MemberReportsView member={member} />
            )}
          </div>
        </Drawer.Body>
        {view === 'detail' && showSuspension ? (
          <Drawer.Footer>
            <Button
              className="flex-1"
              disabled={!canSuspend}
              onClick={() => {
                if (memberId === null || draft.period === null || draft.reason === null) return;
                if (requestingRef.current) return;
                requestingRef.current = true;
                const id = memberId;
                suspend.mutate(
                  { id, input: { period: draft.period, reason: draft.reason, memo: draft.memo } },
                  {
                    onSuccess: () => {
                      if (currentIdRef.current === id) setDraft(EMPTY_DRAFT);
                    },
                    onSettled: () => {
                      requestingRef.current = false;
                    },
                  },
                );
              }}
            >
              {suspendLabel(draft.period)}
            </Button>
          </Drawer.Footer>
        ) : null}
        {view === 'detail' && showUnsuspend ? (
          <Drawer.Footer>
            <Button
              className="flex-1"
              disabled={unsuspend.isPending}
              onClick={() => {
                if (memberId === null || requestingRef.current) return;
                requestingRef.current = true;
                unsuspend.mutate(memberId, {
                  onSettled: () => {
                    requestingRef.current = false;
                  },
                });
              }}
            >
              이용 정지 해제
            </Button>
          </Drawer.Footer>
        ) : null}
      </Drawer.Content>
    </Drawer.Root>
  );
}
