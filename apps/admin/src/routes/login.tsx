import { createFileRoute, redirect } from '@tanstack/react-router';
import { meQueryOptions } from '@/api/auth/queries';
import { LoginPage } from '@/pages/login/LoginPage';

/** 로그인 화면. 이미 로그인했으면 첫 화면으로(기능명세 9.1.1 로직 1) */
export const Route = createFileRoute('/login')({
  beforeLoad: async ({ context }) => {
    // 로그인하지 않았거나(401) 확인하지 못하면 그대로 로그인 화면
    const me = await context.queryClient.ensureQueryData(meQueryOptions()).catch(() => undefined);
    if (me) redirect({ to: '/reports', replace: true, throw: true });
  },
  // 로그인 확인 중에는 관리 화면용 받는 중 자리를 띄우지 않음
  pendingMs: Infinity,
  component: LoginPage,
});
