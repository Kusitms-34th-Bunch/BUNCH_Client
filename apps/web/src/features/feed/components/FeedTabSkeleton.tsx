import { PageShell } from '@/shared/components/layout/PageShell';
import { FeedHeader } from './FeedHeader';
import { FeedListSkeleton } from './FeedSkeleton';

const noop = () => {};

/**
 * 피드 탭을 처음 열 때 로그인 확인을 기다리는 동안의 자리(FeedScreen이 첫 쪽을 받는 중일 때와 같은 모양)
 * 데이터 없이 고정 모양만 그려 확인 전에도 보일 수 있음. 누를 수 없게 바깥(AuthGate)이 막음
 */
export function FeedTabSkeleton({
  notificationsHref,
  bunchHomeHref,
}: {
  notificationsHref: string;
  bunchHomeHref: string;
}) {
  return (
    <PageShell
      collapsibleHeader
      hideScrollbar
      header={
        <FeedHeader
          viewer={undefined}
          viewerPending
          onLogoClick={noop}
          notificationsHref={notificationsHref}
          bunchHomeHref={bunchHomeHref}
        />
      }
    >
      <div className="pt-padding-p8">
        <FeedListSkeleton />
      </div>
    </PageShell>
  );
}
