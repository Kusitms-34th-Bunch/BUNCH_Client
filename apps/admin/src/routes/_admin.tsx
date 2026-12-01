import { createFileRoute, Outlet, useNavigate } from '@tanstack/react-router';
import { AdminLayout } from '@/components/layout/AdminLayout';

export const Route = createFileRoute('/_admin')({
  component: AdminRoute,
});

// 계정명·신고 건수는 인증·API 연동 전 임시 값(#646). 로그아웃은 인증 없이 로그인 화면으로만 이동
const TEMP_ACCOUNT_NAME = 'BUNCH 운영팀';
const TEMP_PENDING_REPORT_COUNT = 12;

function AdminRoute() {
  const navigate = useNavigate();
  return (
    <AdminLayout
      accountName={TEMP_ACCOUNT_NAME}
      pendingReportCount={TEMP_PENDING_REPORT_COUNT}
      onLogout={() => void navigate({ to: '/login' })}
    >
      <Outlet />
    </AdminLayout>
  );
}
