import { Toaster } from '@app/design-system';
import { createRootRoute, Outlet } from '@tanstack/react-router';
import { QueryProvider } from '@/providers/QueryProvider';

export const Route = createRootRoute({
  component: RootLayout,
});

function RootLayout() {
  return (
    <QueryProvider>
      <Outlet />
      {/* 오류 안내 토스트(기능명세 「일시적인 오류가 발생했어요…」)를 띄울 자리, 앱에 한 번만 */}
      <Toaster />
    </QueryProvider>
  );
}
