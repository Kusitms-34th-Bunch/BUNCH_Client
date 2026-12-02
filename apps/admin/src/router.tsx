import { createRouter } from '@tanstack/react-router';
import { RoutePending } from './components/common/RoutePending';
import { createQueryClient } from './providers/queryClient';
import { routeTree } from './routeTree.gen';

/**
 * 앱 QueryClient. route의 접근 제어(beforeLoad)와 화면이 같은 캐시를 쓰도록 router context로도 넘김
 * 어느 요청이든 401이면 캐시를 비우고 로그인 화면으로(1시간 미사용 만료, 기능명세 9.3.1 로직 2)
 */
// 같은 순간 여러 요청이 401을 받아도 로그인 화면 이동은 한 번만(이동은 비동기라 주소 검사만으로는 못 막음)
let redirectingToLogin = false;

export const queryClient = createQueryClient(undefined, {
  onUnauthorized: () => {
    if (redirectingToLogin || router.state.location.pathname === '/login') return;
    redirectingToLogin = true;
    queryClient.clear();
    void router.navigate({ to: '/login', replace: true }).finally(() => {
      redirectingToLogin = false;
    });
  },
});

export const router = createRouter({
  routeTree,
  context: { queryClient },
  defaultPreload: 'intent',
  // 화면 코드(자동 분할)를 받는 동안 이전 화면을 붙잡지 않고 본문을 받는 중 자리로 바꿈
  // 0.1초 안에 끝나면 바꾸지 않고(깜빡임 방지), 바꿨으면 0.3초는 보여 줌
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
