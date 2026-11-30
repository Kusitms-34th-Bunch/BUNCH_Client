'use client';

import { isApiError } from '@app/api-core';
import { toast } from '@app/design-system';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { notFound, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { apiErrorStatus } from '@/shared/api/client/errorStatus';
import { toDomainId } from '@/shared/api/client/ids';
import { PageLoading } from '@/shared/components/loading/PageLoading';
import { useBackOr } from '@/shared/hooks/useBackOr';
import { toastAfterNavigation } from '@/shared/lib/navigation/toastAfterNavigation';
import { loadFailed } from '@/shared/query/loadFailed';
import { myProfileQueryOptions } from '@/shared/query/myProfile';
import { BUNCH_HOME_MESSAGES } from '../../constants/messages';
import { BUNCH_HOME_PATHS } from '../../constants/paths';
import { useBlockRelation } from '../../hooks/useBlockRelation';
import {
  type PrefetchBundle,
  type RememberBundlePreview,
  useOpenBundle,
} from '../../hooks/useOpenBundle';
import { useViewerStale } from '../../hooks/useViewerStale';
import { itemsOfPages } from '../../lib/pages';
import { FOLLOW_STATUS, followIdOf, toOtherBunchProfile } from '../../model/otherBunch';
import { useBlockBunchMutation, useReportBunchMutation } from '../../queries/blocks';
import { useSwitchBunchMutation } from '../../queries/bunchHome';
import {
  type FollowChange,
  otherBunchHomeQueryOptions,
  otherBunchPublishedQueryOptions,
  useFollowBunchMutation,
} from '../../queries/otherBunch';
import { usePrefetchOtherBunchLists } from '../../queries/prefetchLists';
import { BunchHomeError } from '../home/BunchHomeError';
import { BlockedBunchScreen } from './BlockedBunchScreen';
import { OtherBunchMoreMenu } from './OtherBunchMoreMenu';
import { OtherBunchScreen } from './OtherBunchScreen';
import { OtherBunchSkeleton } from './OtherBunchSkeleton';

/**
 * `/bunches/[bunchId]` 다른 번치 프로필: 홈(`EXTERNAL`)·공개 번들과 팔로우를 지금 내 번치(기본 번치) 명의로
 * 내가 속한 번치면 그 번치로 전환해 번치 탭에서 보여 줌. 삭제된 번치(404)는 「삭제된 번치예요.」 뒤 이전 화면, 잘못된 주소는 404, 차단 관계(내가 차단·서버 403)면 접근 제한
 */
export function OtherBunch({
  bunchId,
  prefetchBundle,
  rememberPreview,
}: {
  bunchId: string;
  /** 번들 상세 미리 받기(feed query, route가 조합). 없으면 확인 없이 이동 */
  prefetchBundle?: PrefetchBundle | undefined;
  /** 격자 칸으로 연 번들을 상세가 받는 동안 먼저 그리게 남김(feed, route가 조합) */
  rememberPreview?: RememberBundlePreview | undefined;
}) {
  const router = useRouter();
  const backOr = useBackOr();
  const me = useQuery(myProfileQueryOptions());
  // 번치가 없는 회원은 명의 없이 보기만(null), 아직 모르면 요청하지 않음(undefined)
  const viewerId = me.data ? (me.data.bunch?.id ?? null) : undefined;
  const home = useQuery(otherBunchHomeQueryOptions(bunchId, viewerId));
  const canViewBundles = home.data?.canViewBundles ?? false;
  const published = useInfiniteQuery(
    otherBunchPublishedQueryOptions(bunchId, viewerId, canViewBundles),
  );
  const follow = useFollowBunchMutation(viewerId);
  const { open: openBundle, warm: warmBundle } = useOpenBundle({
    viewerId,
    prefetchBundle,
    rememberPreview,
    onDeleted: () => void published.refetch(),
  });
  const switchBunch = useSwitchBunchMutation();
  const { me: reporter, access } = useBlockRelation(bunchId);
  // 화면을 그린 뒤 볼 수 있는 멤버·팔로워·팔로잉을 미리 받아 들어가면 바로 그려지게 함(차단 확인 뒤, 명의를 안 뒤)
  const prefetchLists = usePrefetchOtherBunchLists();
  const canViewMembers = home.data?.canViewMembers ?? false;
  const canViewRelations = home.data?.canViewRelations ?? false;
  useEffect(() => {
    if (access !== 'visible' || viewerId === undefined) return;
    prefetchLists(bunchId, viewerId, { members: canViewMembers, relations: canViewRelations });
  }, [access, viewerId, bunchId, canViewMembers, canViewRelations, prefetchLists]);
  const blockBunch = useBlockBunchMutation(viewerId);
  const reportBunch = useReportBunchMutation(viewerId);
  // 이 화면에서 차단한 명의·번치 이름(접근 제한으로 바꾸고 제목 초점 뒤 완료 토스트). 명의가 바뀌면 적용하지 않음
  const [blockedBy, setBlockedBy] = useState<{ viewerId: string; name: string } | null>(null);
  // 렌더 중 상태 맞추기: 명의가 바뀌면 버림(토스트가 뜨기 전에, 명의가 돌아와도 다시 적용하지 않게)
  if (blockedBy && blockedBy.viewerId !== viewerId) setBlockedBy(null);
  useEffect(() => {
    if (blockedBy) toast(BUNCH_HOME_MESSAGES.blockedDone(blockedBy.name));
  }, [blockedBy]);
  // 위에서 명의가 다른 값은 버리므로 남아 있으면 지금 명의의 차단
  const justBlocked = blockedBy !== null;
  // 차단 처리 중(로딩 덮개, 다시 눌러도 한 번만: isPending은 다음 렌더부터 반영)
  const [blocking, setBlocking] = useState(false);
  const blockingRef = useRef(false);

  // 내 번치: 지금 번치면 그대로, 다른 소속 번치면 전환한 뒤 번치 탭으로(한 번만)
  const internal = home.data?.accessScope === 'INTERNAL' ? home.data : undefined;
  const moved = useRef(false);
  useEffect(() => {
    if (!internal || moved.current) return;
    moved.current = true;
    if (internal.isCurrentBunch) {
      router.replace(BUNCH_HOME_PATHS.home);
      return;
    }
    switchBunch.mutate(bunchId, {
      onSuccess: () => toastAfterNavigation(BUNCH_HOME_MESSAGES.switched(internal.bunch.name)),
      onError: () => toastAfterNavigation(BUNCH_HOME_MESSAGES.switchFailed),
      onSettled: () => router.replace(BUNCH_HOME_PATHS.home),
    });
  }, [internal, bunchId, router, switchBunch]);

  // 없는 번치(404)는 그사이 삭제된 번치로 보고 안내 뒤 이전 화면으로(기능명세 5.10.1 예외 처리 「제안」, 한 번만)
  // ponytail: 서버 404가 삭제와 없는 번치를 구분하지 않음. 들어오는 길이 모두 실제 번치 링크라 삭제로 봄
  // 내가 차단한 번치는 404여도 접근 제한 화면이 앞섬: 차단 여부를 확인한 뒤(visible)에만 삭제로 보고, 확인 중이면 로딩 유지
  const deleted =
    isApiError(home.error) && home.error.status === 404 && access === 'visible' && !justBlocked;
  const leftDeleted = useRef(false);
  useEffect(() => {
    if (!deleted || leftDeleted.current) return;
    leftDeleted.current = true;
    toastAfterNavigation(BUNCH_HOME_MESSAGES.bunchDeleted);
    backOr(BUNCH_HOME_PATHS.feed);
  }, [deleted, backOr]);

  // 서버가 본 명의가 캐시의 기본 번치와 다르면 다시 받고, 다시 받아도 어긋나면 다시 시도 화면(다른 기기에서 전환 등)
  const { stale: viewerStale, mismatch: viewerMismatch } = useViewerStale(viewerId, home, me);
  // 처리 중 다시 눌러도 한 번만(isPending은 다음 렌더부터 반영), 차단이 끝날 때를 기다릴 수 있게 진행 중인 요청을 둠
  const inflight = useRef<Promise<unknown> | null>(null);

  // 직접 진입이라 돌아갈 기록이 없으면 피드로(지금 입구가 피드)
  const back = () => backOr(BUNCH_HOME_PATHS.feed);
  // 내가 차단한 번치는 서버 응답(404 등)보다 먼저 접근 제한
  if (access === 'blocked' || justBlocked) {
    return <BlockedBunchScreen onBack={back} focusTitle={justBlocked} />;
  }
  // 잘못된 주소는 404 화면, 삭제된 번치는 위에서 이전 화면으로 보내는 동안 로딩
  const errorStatus = apiErrorStatus(home.error);
  if (errorStatus === 400) notFound();
  if (deleted) return <BlockedBunchScreen onBack={back} checking />;
  // 확인 중 404는 화면 모양만(아래 오류 화면이 비치지 않게)
  if (errorStatus === 404 && access === 'checking') return <OtherBunchSkeleton onBack={back} />;
  // ponytail: 상대가 나를 차단한 응답은 명세에 없어 403을 차단으로 봄(비공개는 403이 아니라 canView로 옴), 다른 이유일 수 있어 다시 시도 둠
  if (errorStatus === 403) {
    return (
      <BlockedBunchScreen
        onBack={back}
        onRetry={() => {
          void me.refetch();
          void home.refetch();
        }}
      />
    );
  }
  // 내 정보·홈을 처음부터 못 받았거나, 다른 번치 판단에 필요한 값이 없는 응답이면 다시 시도
  if (
    loadFailed(me) ||
    loadFailed(home) ||
    (home.data && !home.data.accessScope) ||
    viewerMismatch
  ) {
    return (
      <BunchHomeError
        onRetry={() => {
          void me.refetch();
          if (viewerId !== undefined) void home.refetch();
        }}
        onBack={back}
      />
    );
  }
  // 내 번치(INTERNAL)는 번치 탭으로 옮기는 중이라 내용 없이 상태만
  if (internal) return <BlockedBunchScreen onBack={back} checking />;
  // 처음 받는 중·차단 여부 확인 중은 화면 모양만(번치 내용은 아직 그리지 않음)
  if (access === 'checking' || !home.data) return <OtherBunchSkeleton onBack={back} />;

  const data = home.data;
  const status = FOLLOW_STATUS[data.followState ?? 'NONE'];
  // 실패 안내·다시 받기는 mutation이 맡음(meta·onError)
  const run = async (change: FollowChange) => {
    if (inflight.current) throw new Error('already pending');
    const request = follow.mutateAsync({ targetId: bunchId, change });
    inflight.current = request;
    try {
      return await request;
    } finally {
      inflight.current = null;
    }
  };
  const unfollow = () => run({ kind: 'unfollow', followId: followIdOf(data) });
  const bunch = toOtherBunchProfile(
    data,
    published.data && { items: itemsOfPages(published.data.pages, (bundle) => bundle.id) },
  );
  // 차단·신고 직전 서버 명의 확인: 다시 받지 못했거나 명의가 바뀌었으면(다른 기기에서 전환) 보내지 않음
  const confirmViewer = async () => {
    const latest = await home.refetch();
    const serverViewer = latest.data?.currentBunchId;
    if (latest.isError || !latest.data) return undefined;
    // 어긋나면 내 정보 다시 받기는 useViewerStale이 맡음
    if (serverViewer && toDomainId(serverViewer) !== viewerId) return undefined;
    return latest.data;
  };
  /**
   * 차단(화면설계서 2500:67470 2번): 진행 중인 팔로우가 끝나기를 기다려 최신 관계를 받은 뒤 차단하고, 성공하면 남은 팔로우를 해제
   * 그 사이 서버 명의가 바뀌었으면(다른 기기에서 전환) 이전 명의로 차단하지 않음. 실패 안내는 mutation
   */
  const block = async () => {
    if (blockingRef.current) return;
    blockingRef.current = true;
    setBlocking(true);
    try {
      await inflight.current?.catch(() => {});
      const latest = await confirmViewer();
      if (!latest || !viewerId) {
        toast(BUNCH_HOME_MESSAGES.blockFailed);
        return;
      }
      const following = latest.followState && latest.followState !== 'NONE';
      await blockBunch.mutateAsync({
        targetId: bunchId,
        followId: following ? followIdOf(latest) : undefined,
      });
      setBlockedBy({ viewerId, name: bunch.name });
    } catch {
      // 실패 안내는 mutation 공통 토스트(meta)
    } finally {
      blockingRef.current = false;
      setBlocking(false);
    }
  };

  return (
    <>
      {blocking ? <PageLoading /> : null}
      <OtherBunchScreen
        // 차단 중 안내는 화면의 늘 있는 상태 영역에 실음
        notice={blocking ? BUNCH_HOME_MESSAGES.blocking : undefined}
        bunch={bunch}
        status={status}
        locked={!canViewBundles}
        // 명의를 다시 확인하는 동안에는 다른 번치 명의로 보내지 않게 막음
        busy={follow.isPending || viewerStale || blocking}
        // 번치가 없는 회원은 팔로우할 명의가 없어 버튼을 숨김
        canFollow={viewerId !== null}
        canViewRelations={data.canViewRelations ?? false}
        canViewMembers={data.canViewMembers ?? false}
        onOpenBundle={(bundleId) => {
          const cell = bunch.completedBundles.find((bundle) => bundle.id === bundleId);
          return openBundle(
            bunchId,
            bundleId,
            cell && { ...cell, bunchName: bunch.name, bunchImageSrc: bunch.imageSrc },
          );
        }}
        onPressBundle={(bundleId) => warmBundle(bunchId, bundleId)}
        bundlesMore={published}
        onBack={back}
        // 내 번치(차단·신고 명의)를 모르거나 명의를 다시 확인하는 동안에는 더보기를 숨김
        // 차단 중에는 덮개가 막고, 실패하면 덮개가 초점을 더보기로 돌려주도록 그대로 둠
        more={
          reporter &&
          !viewerStale && (
            <OtherBunchMoreMenu
              bunchName={bunch.name}
              reporterName={reporter.name}
              onBlock={() => void block()}
              // 차단 중(덮개는 가상 커서를 막지 못함)이거나 명의를 확인하지 못하면 신고를 받지 않음
              onReport={async (value) => {
                if (blockingRef.current) throw new Error('blocking');
                if (!(await confirmViewer())) throw new Error('viewer changed');
                // 확인을 기다리는 사이 차단을 시작했을 수 있음
                if (blockingRef.current) throw new Error('blocking');
                return reportBunch.mutateAsync({ targetId: bunchId, ...value });
              }}
            />
          )
        }
        onFollow={() => run({ kind: 'follow' })}
        onUnfollow={unfollow}
      />
    </>
  );
}
