import { createRouter } from '@tanstack/react-router';
import { RoutePending } from './components/common/RoutePending';
import { clearFeedbackSession } from './components/layout/feedbackWidgetLoader';
import { createQueryClient } from './providers/queryClient';
import { routeTree } from './routeTree.gen';

// 여러 요청이 동시에 401을 받아도 이동은 한 번만(이동이 비동기라 주소 검사로는 못 막음)
let redirectingToLogin = false;

export const queryClient = createQueryClient(undefined, {
  onUnauthorized: () => {
    if (redirectingToLogin || router.state.location.pathname === '/login') return;
    redirectingToLogin = true;
    queryClient.clear();
    // 세션 만료도 로그아웃처럼 피드백 참여를 지움(다음 관리자가 이전 이름으로 쓰지 않게)
    clearFeedbackSession();
    void router.navigate({ to: '/login', replace: true }).finally(() => {
      redirectingToLogin = false;
    });
  },
});

export const router = createRouter({
  routeTree,
  context: { queryClient },
  defaultPreload: 'intent',
  // 0.1초 안에 끝나면 받는 중 자리를 띄우지 않고, 띄웠으면 0.3초 유지(깜빡임 방지)
  defaultPendingComponent: RoutePending,
  defaultPendingMs: 100,
  defaultPendingMinMs: 300,
  scrollRestoration: true,
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
