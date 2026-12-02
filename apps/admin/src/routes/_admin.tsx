import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Outlet, useNavigate } from '@tanstack/react-router';
import { AdminLayout } from '@/components/layout/AdminLayout';
import { pendingReportCountQueryOptions } from '@/features/reports/queries/reports';

export const Route = createFileRoute('/_admin')({
  component: AdminRoute,
});

// 계정명은 인증 연동 전 임시 값(#646). 로그아웃은 인증 없이 로그인 화면으로만 이동
const TEMP_ACCOUNT_NAME = 'BUNCH 운영팀';

function AdminRoute() {
  const navigate = useNavigate();
  // 「접수」 신고 건수(기능명세 9.3.1), 받기 전·실패는 0으로 보고 배지 숨김
  const { data: pendingReportCount = 0 } = useQuery(pendingReportCountQueryOptions());
  return (
    <AdminLayout
      accountName={TEMP_ACCOUNT_NAME}
      pendingReportCount={pendingReportCount}
      onLogout={() => void navigate({ to: '/login' })}
    >
      <Outlet />
    </AdminLayout>
  );
}
