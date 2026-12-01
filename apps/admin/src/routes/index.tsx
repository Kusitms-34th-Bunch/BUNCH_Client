import { createFileRoute, Navigate } from '@tanstack/react-router';

// 첫 화면은 회원 조회 및 정지(기능명세 9.1.3)
export const Route = createFileRoute('/')({
  component: () => <Navigate to="/members" replace />,
});
