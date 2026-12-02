import { Toaster } from '@app/design-system';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { createRootRouteWithContext, Outlet } from '@tanstack/react-router';
import { TEMPORARY_ERROR } from '@/lib/messages';

export type RouterContext = {
  /** route의 접근 제어(beforeLoad)와 화면이 함께 쓰는 캐시 */
  queryClient: QueryClient;
};

export const Route = createRootRouteWithContext<RouterContext>()({
  component: RootLayout,
});

function RootLayout() {
  const { queryClient } = Route.useRouteContext();
  return (
    <QueryClientProvider client={queryClient}>
      <Outlet />
      {/* 오류 안내 토스트를 띄울 자리, 앱에 한 번만. 공통 실패 문구는 떠 있는 동안 다시 와도 겹쳐 띄우지 않음(web과 같음) */}
      <Toaster ignoreRepeatsOf={[TEMPORARY_ERROR]} />
    </QueryClientProvider>
  );
}
