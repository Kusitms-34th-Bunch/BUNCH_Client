'use client';

import { Header, LineChevronRightLargeIcon, TextButton } from '@app/design-system';
import { NotificationCard } from '@app/design-system/web';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { HeaderBackButton } from '@/shared/components/layout/HeaderBackButton';
import { PageShell } from '@/shared/components/layout/PageShell';
import { useHoldScrollOnLeave } from '@/shared/hooks/scroll/useHoldScrollOnLeave';
import { useScrollInHistory } from '@/shared/hooks/scroll/useScrollInHistory';
import type { ListMoreQuery } from '../../lib/pages';
import type { BunchNotification } from '../../lib/types';
import { BUNCH_HOME_MESSAGES } from '../../constants/messages';
import { BUNCH_HOME_PATHS } from '../../constants/paths';
import { ListMore } from '../ListMore';
import { BunchNotificationsSkeleton } from './BunchNotificationsSkeleton';

// 빈 목록 안내를 새로 붙은 상태 영역에 채우기까지 기다리는 시간
const EMPTY_NOTICE_DELAY_MS = 150;

type BunchNotificationsScreenProps = {
  /** 지금 번치 이름(제목 낭독용). 아직 모르면 undefined */
  bunchName: string | undefined;
  /** 최신순 알림. 아직 모르면 목록을 그리지 않음 */
  notifications: readonly BunchNotification[] | undefined;
  /** 읽지 않은 알림이 있는지(서버 수 기준, 받아 온 첫 쪽 밖도 포함) */
  hasUnread: boolean;
  onBack: () => void;
  /** 모두 읽음. 끝나면 결과를 낭독, 실패하면 reject(안내는 부르는 쪽) */
  onReadAll: () => Promise<unknown>;
  /** 알림을 눌렀을 때(읽음과 종류별 이동은 부르는 쪽) */
  onOpen: (_notification: BunchNotification) => void;
  /** 목록 끝 이어서 받기(51번째부터, 5.12.1 로직 3) */
  more?: ListMoreQuery | undefined;
};

/**
 * 번치 알림 목록(기능명세 5.12, Figma 1892:36947, 화면설계서 2236:41816 3-1): 설정 안내 줄, 알림 카드, 「모두 읽음」
 */
export function BunchNotificationsScreen({
  bunchName,
  notifications,
  hasUnread,
  onBack,
  onReadAll,
  onOpen,
  more,
}: BunchNotificationsScreenProps) {
  // 「모두 읽음」 결과 낭독(카드 이름만 바뀌어 스크린 리더가 알 수 없음, 초점은 비활성이 되는 버튼에서 제목으로 옮김)
  const [status, setStatus] = useState('');
  const frame = useRef(0);
  // 모두 읽음 요청 중 다시 눌러도 한 번만
  const reading = useRef(false);
  const listRef = useRef<HTMLUListElement>(null);
  // 모두 읽은 뒤 버튼이 비활성이 되면 초점을 잃으므로 화면 제목으로 옮김
  const titleRef = useRef<HTMLHeadingElement>(null);
  const readAllRef = useRef<HTMLButtonElement>(null);
  // 알림을 눌러 상세에 갔다 뒤로 오면 보던 위치로(목록을 받은 뒤 복원, #736)
  useScrollInHistory(titleRef, notifications !== undefined);
  // 상세로 밀려 나가는 동안 맨 위로 튀지 않게(같은 짝: 피드·콕한 장소)
  useHoldScrollOnLeave(titleRef, notifications !== undefined);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  // 빈 목록 안내는 화면이 붙은 다음 프레임에 채움(받는 중 화면에서 바뀌며 새로 붙은 상태 영역이 처음부터 글자를 담으면 읽히지 않음)
  const empty = notifications?.length === 0;
  useEffect(() => {
    const message = BUNCH_HOME_MESSAGES.noNotifications;
    // 새 상태 영역을 보조 기술이 등록할 시간(한 프레임은 짧음)
    const timer = setTimeout(
      () => setStatus((current) => (empty ? message : current === message ? '' : current)),
      EMPTY_NOTICE_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [empty]);
  const readAll = () => {
    // 번치를 아직 모르면(hydration 전) 읽을 목록이 없어 결과도 알리지 않음
    if (!notifications) return;
    // 같은 문구를 다시 채워도 읽히도록 비운 뒤 다음 프레임에 채움
    const announce = (message: string) => {
      setStatus('');
      cancelAnimationFrame(frame.current);
      frame.current = requestAnimationFrame(() => setStatus(message));
    };
    // 읽을 알림이 없으면 버튼이 비활성이라 요청하지 않음(기능명세 5.12.1)
    if (!hasUnread || reading.current) return;
    reading.current = true;
    // 응답 전에 버튼이 먼저 비활성이 되면 초점이 body로 빠질 수 있어 누를 때의 초점을 기억
    const focusedButton = document.activeElement === readAllRef.current;
    onReadAll()
      .then(
        () => {
          // 버튼에 있던 초점이 남아 있거나 비활성으로 빠졌으면 제목으로(그사이 다른 곳으로 옮겼으면 그대로)
          const active = document.activeElement;
          if (
            focusedButton &&
            (active === readAllRef.current || active === document.body || active === null)
          ) {
            // 맨 위 sr-only 제목이라 보던 위치에서 끌어올리지 않게
            titleRef.current?.focus({ preventScroll: true });
          }
          announce(BUNCH_HOME_MESSAGES.readAllDone);
        },
        () => {},
      )
      .finally(() => {
        reading.current = false;
      });
  };

  return (
    <PageShell
      data-app-background="secondary"
      className="bg-surface-secondary"
      header={
        <Header
          className="bg-surface-secondary"
          leading={<HeaderBackButton tone="subtle" onClick={onBack} />}
          // Figma 「모두 읽음」(TextButton sm)
          trailing={
            // 안 읽은 알림이 없으면 비활성(기능명세 5.12.1)
            <TextButton
              ref={readAllRef}
              size="sm"
              disabled={!notifications || !hasUnread}
              onClick={readAll}
            >
              모두 읽음
            </TextButton>
          }
        />
      }
    >
      <h1 ref={titleRef} tabIndex={-1} className="sr-only">
        {bunchName ? `${bunchName} 알림` : '알림'}
      </h1>
      <p role="status" className="sr-only">
        {/* 받는 중 안내는 감싼 QueryBoundary가 읽음 */}
        {notifications === undefined ? '' : status}
      </p>
      {/* 헤더 아래 12, 안내 줄과 목록 사이 24, 카드 사이 8(Figma 1892:36948) */}
      {/* 아래 여백에 Safe Area를 더함: 화면 끝까지 스크롤되고 마지막 카드와 키보드 포커스는 홈 인디케이터 위에서 멈춤(route의 data-bottom-bleed) */}
      <div className="gap-s12 pt-padding-p6 px-padding-p8 flex flex-col pb-[calc(var(--spacing-s8)+var(--safe-area-bottom))] **:scroll-mb-(--safe-area-bottom)">
        {/* 누르면 알림 설정(MY 7.3, 5.12.1 상세 3) */}
        <Link
          href={BUNCH_HOME_PATHS.notificationSettings}
          className="bg-surface-tertiary rounded-r5 px-padding-p8 py-padding-p6 typography-body-3-regular text-text-tertiary gap-s4 focus-visible:outline-border-brand flex items-center justify-between break-keep focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          {BUNCH_HOME_MESSAGES.notificationSettingsNudge}
          <LineChevronRightLargeIcon aria-hidden className="text-icon-quaternary shrink-0" />
        </Link>
        {notifications === undefined ? <BunchNotificationsSkeleton /> : null}
        {notifications && notifications.length > 0 ? (
          <ul ref={listRef} tabIndex={-1} className="gap-s4 flex flex-col outline-none">
            {notifications.map((notification) => (
              <li key={notification.id}>
                <NotificationCard
                  title={notification.title}
                  description={notification.description}
                  time={notification.time}
                  unread={notification.unread}
                  onClick={() => onOpen(notification)}
                />
              </li>
            ))}
          </ul>
        ) : null}
        {notifications && more ? <ListMore query={more} listRef={listRef} /> : null}
      </div>
    </PageShell>
  );
}
