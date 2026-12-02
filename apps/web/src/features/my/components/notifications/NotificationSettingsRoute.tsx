'use client';

import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useBackOr } from '@/shared/hooks/useBackOr';
import { playHaptic } from '@/shared/lib/native/haptic';
import { toastAfterNavigation } from '@/shared/lib/navigation/toastAfterNavigation';
import type { DeviceNotificationPermission } from '../../lib/types';
import { MY_MESSAGES } from '../../constants/messages';
import { MY_PATHS } from '../../constants/paths';
import { useDeviceNotificationPermission } from '../../hooks/useDeviceNotificationPermission';
import { pushPatch, toNotificationSettings, typePatch } from '../../lib/notificationPreferences';
import {
  notificationSettingsQueryOptions,
  useUpdateNotificationSettingsMutation,
} from '../../queries/notifications';
import { NotificationSettingsScreen } from './NotificationSettingsScreen';

/**
 * 알림 설정과 푸시 수신 설정 API·기기 알림 권한을 잇는 컨테이너
 * 설정값을 받을 때까지 토글 자리만 스켈레톤(헤더는 실제라 바로 뒤로 갈 수 있음), 받지 못하면 이전 화면으로 돌아가 그 화면에서 오류 토스트를 보임(기능명세서 7.3.1 예외)
 */
export function NotificationSettingsRoute() {
  const backOr = useBackOr();
  const query = useQuery(notificationSettingsQueryOptions());
  const update = useUpdateNotificationSettingsMutation();
  const { permission, ready, checking, openSettings, askPermission } =
    useDeviceNotificationPermission();
  const failed = query.isError && !query.data && query.fetchStatus === 'idle';
  const text = MY_MESSAGES.notifications;
  // 영역이 먼저 마운트된 뒤에 문구를 채워야 스크린 리더가 변화로 읽음(영역과 문구가 함께 생기면 읽히지 않을 수 있음)
  const [mounted, setMounted] = useState(false);
  // 기기 알림 권한이 화면에 머무는 중 바뀌면 배너가 생기거나 사라지므로 변화를 낭독으로 알림(처음 값은 알리지 않음)
  const [permissionNotice, setPermissionNotice] = useState('');
  // 권한을 처음 확인한 값(변화 안내의 기준). 쉘에서 첫 상태를 받기 전의 초기값은 기준으로 쓰지 않음
  const baselinePermission = useRef<DeviceNotificationPermission | null>(null);
  // backOr는 렌더마다 새로 만들어지므로 한 번만 돌아가도록 막음
  const left = useRef(false);

  useEffect(() => {
    const timer = setTimeout(() => setMounted(true), 0);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!ready) return;
    if (baselinePermission.current === null) {
      baselinePermission.current = permission;
      return;
    }
    if (baselinePermission.current === permission) return;
    baselinePermission.current = permission;
    setPermissionNotice(permission === 'denied' ? text.deviceOffAnnounce : text.deviceOnAnnounce);
  }, [ready, permission, text.deviceOffAnnounce, text.deviceOnAnnounce]);

  useEffect(() => {
    if (!failed || left.current) return;
    left.current = true;
    toastAfterNavigation(MY_MESSAGES.notifications.loadFailed);
    backOr(MY_PATHS.home);
  }, [failed, backOr]);

  return (
    <>
      {/* 불러오는 중임을 스크린 리더에 알림(스켈레톤은 숨김이라 안내를 여기서 맡음) */}
      <p role="status" className="sr-only">
        {mounted && query.isPending ? text.loading : ''}
      </p>
      <p role="status" className="sr-only">
        {permissionNotice}
      </p>
      {query.data || query.isPending ? (
        <NotificationSettingsScreen
          settings={query.data ? toNotificationSettings(query.data) : undefined}
          devicePermission={permission}
          devicePermissionChecking={checking}
          // 누른 토글만 햅틱(켜고 끌 때 모두). 저장 실패로 되돌아갈 때·비활성 토글은 onChange가 없어 울리지 않음
          onChangePush={(checked) => {
            playHaptic('tap');
            update.mutate(pushPatch(checked));
            // 켤 때 기기 권한을 아직 정하지 않았으면 함께 물음(끄고 다시 켜면 권한과 기기 등록이 맞춰짐)
            if (checked) void askPermission();
          }}
          onChangeType={(type, checked) => {
            playHaptic('tap');
            update.mutate(typePatch(type, checked));
            if (checked) void askPermission();
          }}
          onOpenDeviceSettings={openSettings}
          onBack={() => {
            // 이미 떠났으면 받기 실패 effect가 한 번 더 뒤로 가지 않게
            left.current = true;
            backOr(MY_PATHS.home);
          }}
        />
      ) : null}
    </>
  );
}
