import { isApiError } from '@app/api-core';
import { toast } from '@app/design-system';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Outlet, redirect, useNavigate, useRouter } from '@tanstack/react-router';
import { useEffect, useRef } from 'react';
import { meQueryOptions, useLogoutMutation } from '@/api/auth/queries';
import { pendingReportCountQueryOptions } from '@/api/reports/queries';
import { AdminLayout } from '@/components/layout/AdminLayout';
import { FeedbackWidget } from '@/components/layout/FeedbackWidget';
import { clearFeedbackSession } from '@/components/layout/feedbackWidgetLoader';
import { TEMPORARY_ERROR } from '@/lib/messages';

/** 로그인하지 않았으면 로그인 화면으로(기능명세 9.1.1 로직 2). 실제 거절은 백엔드가 담당 */
export const Route = createFileRoute('/_admin')({
  beforeLoad: async ({ context }) => {
    try {
      await context.queryClient.ensureQueryData(meQueryOptions());
    } catch (error) {
      // 일시 장애도 관리 화면을 열지 않고 로그인 화면으로(9.1.1 예외 처리)
      if (!(isApiError(error) && error.status === 401)) toast(TEMPORARY_ERROR);
      redirect({ to: '/login', replace: true, throw: true });
    }
  },
  // 사이드바 없는 받는 중 자리가 뜬 뒤 로그인 화면으로 가는 깜빡임 방지
  pendingMs: Infinity,
  component: AdminRoute,
});

// 메뉴 화면과 navigate로만 들어가 intent 미리 받기를 못 타는 스팟 등록·수정 화면의 코드 선로딩
// 실패는 lazyRouteComponent가 그릴 때 처리해 별도 처리 불필요
const PRELOAD_ROUTE_IDS = [
  '/_admin/reports',
  '/_admin/members',
  '/_admin/spots',
  '/_admin/spots_/new',
  '/_admin/spots_/$spotId/edit',
] as const;

function AdminRoute() {
  const navigate = useNavigate();
  const router = useRouter();
  useEffect(() => {
    for (const id of PRELOAD_ROUTE_IDS) void router.loadRouteChunk(router.routesById[id]);
  }, [router]);
  const { data: me } = useQuery(meQueryOptions());
  // 받기 전·실패는 0으로 배지 숨김(기능명세 9.3.1)
  const { data: pendingReportCount = 0 } = useQuery(pendingReportCountQueryOptions());
  const logout = useLogoutMutation();
  // 같은 틱의 연타는 isPending이 아직 false라 ref로 막음
  const loggingOut = useRef(false);
  return (
    <AdminLayout
      accountName={me?.username ?? ''}
      profileImageSrc={me?.profileImageUrl ?? undefined}
      pendingReportCount={pendingReportCount}
      // 확인 없이 로그아웃(9.3.1). 실패하면 쿠키가 남아 이동하지 않음
      onLogout={() => {
        if (loggingOut.current) return;
        loggingOut.current = true;
        logout.mutate(undefined, {
          onSuccess: () => {
            // 공용 PC에서 다음 관리자가 이전 팀원 이름으로 피드백을 남기지 않게
            clearFeedbackSession();
            void navigate({ to: '/login', replace: true });
          },
          onSettled: () => {
            loggingOut.current = false;
          },
        });
      }}
    >
      <Outlet />
      <FeedbackWidget />
    </AdminLayout>
  );
}
