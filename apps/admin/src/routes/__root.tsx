import { Toaster } from '@app/design-system';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { createRootRouteWithContext, Outlet } from '@tanstack/react-router';
import { TEMPORARY_ERROR } from '@/lib/messages';

export type RouterContext = {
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
      {/* 공통 실패 문구는 떠 있는 동안 다시 와도 겹침 방지 */}
      <Toaster ignoreRepeatsOf={[TEMPORARY_ERROR]} />
    </QueryClientProvider>
  );
}
