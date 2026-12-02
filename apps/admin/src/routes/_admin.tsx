import { isApiError } from '@app/api-core';
import { toast } from '@app/design-system';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Outlet, redirect, useNavigate, useRouter } from '@tanstack/react-router';
import { useEffect, useRef } from 'react';
import { meQueryOptions, useLogoutMutation } from '@/api/auth/queries';
import { pendingReportCountQueryOptions } from '@/api/reports/queries';
import { AdminLayout } from '@/components/layout/AdminLayout';
import { TEMPORARY_ERROR } from '@/lib/messages';

/**
 * 관리 화면 틀. 로그인하지 않았으면 로그인 화면으로(기능명세 9.1.1 로직 2)
 * 화면 이동용 확인이고, 실제 거절은 백엔드가 모든 어드민 API에서 함(BFF는 토큰이 없으면 401)
 */
export const Route = createFileRoute('/_admin')({
  beforeLoad: async ({ context }) => {
    try {
      await context.queryClient.ensureQueryData(meQueryOptions());
    } catch (error) {
      // 로그인 여부를 알 수 없는 일시 장애도 관리 화면은 열지 않고, 로그인 화면에서 다시 시도하게 함(9.1.1 예외 처리)
      if (!(isApiError(error) && error.status === 401)) toast(TEMPORARY_ERROR);
      redirect({ to: '/login', replace: true, throw: true });
    }
  },
  // 로그인 확인 중에는 받는 중 자리를 띄우지 않음(사이드바 없는 본문 자리가 뜬 뒤 로그인 화면으로 가지 않게). 메뉴 화면의 받는 중 자리는 그대로
  pendingMs: Infinity,
  component: AdminRoute,
});

// 관리 화면에 들어오면 코드를 미리 받아 옮길 때 기다리지 않게 함. 사이드바 메뉴 화면과,
// 링크가 아니라 navigate로 들어가 hover 미리 받기(intent)를 못 타는 스팟 등록·수정 화면
// 받기에 실패해도 promise는 거부되지 않음(lazyRouteComponent가 오류를 기억해 두고 그릴 때 던지거나, 파일을 못 받았으면 한 번 새로고침). 실제 이동과 같은 경로라 따로 처리하지 않음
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
  // 「접수」 신고 건수(기능명세 9.3.1), 받기 전·실패는 0으로 보고 배지 숨김
  const { data: pendingReportCount = 0 } = useQuery(pendingReportCountQueryOptions());
  const logout = useLogoutMutation();
  // 같은 틱의 연타는 isPending이 아직 false라 ref로 막음
  const loggingOut = useRef(false);
  return (
    <AdminLayout
      accountName={me?.username ?? ''}
      profileImageSrc={me?.profileImageUrl ?? undefined}
      pendingReportCount={pendingReportCount}
      // 확인 없이 로그아웃하고 로그인 화면으로(9.3.1). BFF에 닿지 못하면 쿠키가 남아 있어 이동하지 않음(실패 토스트는 공통 처리)
      onLogout={() => {
        if (loggingOut.current) return;
        loggingOut.current = true;
        logout.mutate(undefined, {
          onSuccess: () => void navigate({ to: '/login', replace: true }),
          onSettled: () => {
            loggingOut.current = false;
          },
        });
      }}
    >
      <Outlet />
    </AdminLayout>
  );
}
