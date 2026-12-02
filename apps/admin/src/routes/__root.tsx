import { Toaster } from '@app/design-system';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { createRootRouteWithContext, Outlet } from '@tanstack/react-router';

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
      {/* 오류 안내 토스트(기능명세 「일시적인 오류가 발생했어요…」)를 띄울 자리, 앱에 한 번만 */}
      <Toaster />
    </QueryClientProvider>
  );
}
