import { createFileRoute, Navigate } from '@tanstack/react-router';

// 첫 화면은 신고 조회 및 처리(기능명세 9.1.3·9.3.1)
export const Route = createFileRoute('/')({
  component: () => <Navigate to="/reports" replace />,
});
