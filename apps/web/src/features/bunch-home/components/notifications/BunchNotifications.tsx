'use client';

import { toast } from '@app/design-system';
import { useSuspenseInfiniteQuery, useSuspenseQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { toDomainId } from '@/shared/api/client/ids';
import { QueryBoundary } from '@/shared/components/boundary/QueryBoundary';
import { useBackOr } from '@/shared/hooks/useBackOr';
import { myProfileQueryOptions } from '@/shared/query/myProfile';
import { BUNCH_HOME_MESSAGES } from '../../constants/messages';
import { BUNCH_HOME_PATHS } from '../../constants/paths';
import { itemsOfPages } from '../../lib/pages';
import { notificationPath, toBunchNotifications } from '../../model/notifications';
import {
  bunchNotificationsQueryOptions,
  useOpenNotificationMutation,
  useReadAllNotificationsMutation,
} from '../../queries/notifications';
import { AccessNoticeDialog } from '../home/AccessNoticeDialog';
import { BunchHomeError } from '../home/BunchHomeError';
import { BunchNotificationsScreen } from './BunchNotificationsScreen';

// 받는 중 화면에는 목록이 없어 「모두 읽음」·열기를 부르지 않음
const NOT_READY = () => Promise.reject(new Error('notifications not loaded'));
const NO_OP = () => undefined;
// 열기 응답(available)을 기다리는 최대 시간. 넘기면 기다리지 않고 이동(도착 화면이 안내, #653)
const OPEN_CHECK_MS = 300;
const TIMED_OUT = Symbol('timed out');
const withinOpenCheck = <T,>(promise: Promise<T>) => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<typeof TIMED_OUT>((resolve) => {
    timer = setTimeout(() => resolve(TIMED_OUT), OPEN_CHECK_MS);
  });
  return Promise.race([promise, deadline]).finally(() => clearTimeout(timer));
};
// available false면 이동을 막는 종류와 안내(서버 명세에 false 조건이 없어 넓히지 않음, #653). 그 밖은 이동하고 도착 화면이 안내
// 댓글 알림은 번들 삭제인지 댓글만 삭제인지 몰라 원인을 단정하지 않는 문구
const BLOCKED_MESSAGES: Partial<Record<string, string>> = {
  BUNDLE: BUNCH_HOME_MESSAGES.bundleDeleted,
  DRAFT: BUNCH_HOME_MESSAGES.bundleDeleted,
  BUNDLE_COMMENTS: BUNCH_HOME_MESSAGES.notificationUnavailable,
};

/**
 * `/bunch/notifications` 지금 번치(`members/me` 기본 번치)의 알림 목록: 누르면 열기(읽음 + 종류별 화면 이동), 「모두 읽음」
 * 알림은 내 번치 안의 것이라 명의가 바뀌어도 그 번치의 읽음으로 처리됨(다른 번치 명의로 나가는 요청 없음)
 * 받는 중·실패·다시 시도는 `QueryBoundary`(ADR 022)
 */
export function BunchNotifications() {
  const backOr = useBackOr();
  // 직접 진입이라 돌아갈 기록이 없으면 번치 홈으로 이동
  const back = () => backOr(BUNCH_HOME_PATHS.home);
  const pending = (
    <BunchNotificationsScreen
      bunchName={undefined}
      notifications={undefined}
      hasUnread={false}
      onBack={back}
      onReadAll={NOT_READY}
      onOpen={NO_OP}
    />
  );

  return (
    <QueryBoundary
      pending={pending}
      pendingLabel={BUNCH_HOME_MESSAGES.notificationsLoading}
      failed={(retry) => <BunchHomeError onRetry={retry} onBack={back} title="알림" />}
    >
      <NotificationsOfMyBunch pending={pending} onBack={back} />
    </QueryBoundary>
  );
}

/** 내 정보로 번치를 알아낸 뒤 그 번치의 알림을 받음. 번치가 없는 회원은 번치 탭(번치 없음 안내)으로 */
function NotificationsOfMyBunch({ pending, onBack }: { pending: ReactNode; onBack: () => void }) {
  const router = useRouter();
  const { data: me } = useSuspenseQuery(myProfileQueryOptions());
  const bunch = me.bunch ?? undefined;
  useEffect(() => {
    if (!bunch) router.replace(BUNCH_HOME_PATHS.home);
  }, [bunch, router]);

  return bunch ? (
    // 명의가 바뀌면 열기 잠금·안내 창 상태를 새 번치로 초기화
    <NotificationList key={bunch.id} bunchId={bunch.id} bunchName={bunch.name} onBack={onBack} />
  ) : (
    pending
  );
}

function NotificationList({
  bunchId,
  bunchName,
  onBack,
}: {
  bunchId: string;
  bunchName: string;
  onBack: () => void;
}) {
  const router = useRouter();
  const list = useSuspenseInfiniteQuery(bunchNotificationsQueryOptions(bunchId));
  const open = useOpenNotificationMutation(bunchId);
  const readAll = useReadAllNotificationsMutation(bunchId);
  // 같은 알림을 연달아 눌러도 한 번만 열기(이동은 다음 화면이 뜰 때까지 이어짐)
  const opening = useRef(false);
  // 열기 응답을 기다리는 사이 이 화면을 떠났으면 이동·안내하지 않음(Strict Mode의 다시 붙음도 맞게 본문에서 풂)
  const left = useRef(false);
  useEffect(() => {
    left.current = false;
    return () => {
      left.current = true;
    };
  }, []);
  // 접근 불가 알림(`ACCESS_NOTICE`)은 이동할 화면 없이 이 화면에서 안내 창을 띄움
  const [noticeId, setNoticeId] = useState<string>();
  const closeNotice = () => {
    setNoticeId(undefined);
    opening.current = false;
  };

  return (
    <>
      <BunchNotificationsScreen
        bunchName={bunchName}
        notifications={toBunchNotifications({
          items: itemsOfPages(list.data.pages, (item) => item.id),
        })}
        // 읽지 않은 수는 가장 최근에 받은 쪽의 값(쪽마다 같은 서버 수)
        hasUnread={(list.data.pages.at(-1)?.unreadCount ?? 0) > 0}
        more={list}
        onBack={onBack}
        onReadAll={() => readAll.mutateAsync()}
        // 열기 요청의 available이 짧게(300ms) 안에 오면 갈 화면이 없어진 알림은 이동하지 않고 이 목록에서 안내(#653)
        // 늦거나 실패하면 기다리지 않고 목록의 이동 대상으로 감(갈 수 없게 된 대상은 도착 화면이 안내)
        onOpen={(notification) => {
          const item = list.data.pages
            .flatMap((page) => page.items)
            .find((candidate) => toDomainId(candidate.id) === notification.id);
          if (!item || opening.current) return;
          opening.current = true;
          const opened = open.mutateAsync(notification.id);
          if (item.target.kind === 'ACCESS_NOTICE' && item.target.noticeId) {
            opened.catch(NO_OP);
            setNoticeId(toDomainId(item.target.noticeId));
            return;
          }
          void withinOpenCheck(opened)
            .catch((): typeof TIMED_OUT => TIMED_OUT)
            .then((result) => {
              if (left.current) return;
              const answered = result === TIMED_OUT ? undefined : result;
              const blocked = BLOCKED_MESSAGES[item.target.kind];
              if (answered && !answered.available && blocked) {
                opening.current = false;
                toast(blocked);
                return;
              }
              // 제때 온 응답의 대상이 열기 시점에 서버가 정한 것이라 더 최신(없거나 늦으면 목록의 대상)
              router.push(
                notificationPath((answered?.available && answered.target) || item.target),
              );
            });
        }}
      />
      {noticeId ? (
        <AccessNoticeDialog
          noticeId={noticeId}
          onClosed={closeNotice}
          onFailed={() => {
            closeNotice();
            toast(BUNCH_HOME_MESSAGES.notificationUnavailable);
          }}
        />
      ) : null}
    </>
  );
}
