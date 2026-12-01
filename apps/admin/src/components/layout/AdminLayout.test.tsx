import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdminLayout } from './AdminLayout';

afterEach(cleanup);

const renderAt = (
  path: string,
  {
    pendingReportCount = 12,
    onLogout = () => {},
  }: { pendingReportCount?: number; onLogout?: () => void } = {},
) => {
  const rootRoute = createRootRoute({
    component: () => (
      <AdminLayout
        accountName="BUNCH 운영팀"
        pendingReportCount={pendingReportCount}
        onLogout={onLogout}
      >
        <Outlet />
      </AdminLayout>
    ),
  });
  const page = (to: string, title: string) =>
    createRoute({ getParentRoute: () => rootRoute, path: to, component: () => <h1>{title}</h1> });
  const router = createRouter({
    routeTree: rootRoute.addChildren([
      page('/members', '회원'),
      page('/reports', '신고'),
      page('/spots', '스팟'),
    ]),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  return render(<RouterProvider router={router} />);
};

describe('AdminLayout', () => {
  it('메뉴 3개를 그리고 지금 화면 메뉴만 현재 페이지로 표시한다', async () => {
    renderAt('/reports');
    const nav = await screen.findByRole('navigation', { name: '관리 메뉴' });
    const links = within(nav).getAllByRole('link');

    expect(links.map((link) => link.textContent)).toEqual([
      '회원 조회 및 정지',
      '신고 조회 및 처리 12',
      '번치 스팟 관리',
    ]);
    expect(within(nav).getByRole('link', { name: '신고 조회 및 처리 12' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(nav).getByRole('link', { name: '회원 조회 및 정지' })).not.toHaveAttribute(
      'aria-current',
    );
  });

  it('메뉴를 누르면 그 화면으로 이동하고 표시도 옮긴다', async () => {
    renderAt('/members');
    fireEvent.click(await screen.findByRole('link', { name: '번치 스팟 관리' }));

    expect(await screen.findByRole('heading', { name: '스팟' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '번치 스팟 관리' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('접수 신고가 0건이면 건수 배지를 숨긴다', async () => {
    renderAt('/members', { pendingReportCount: 0 });

    expect(await screen.findByRole('link', { name: '신고 조회 및 처리' })).toBeInTheDocument();
  });

  it('관리자 계정명과 로그아웃 버튼을 그리고 누르면 로그아웃을 부른다', async () => {
    const onLogout = vi.fn();
    renderAt('/members', { onLogout });

    expect(await screen.findByText('BUNCH 운영팀')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '로그아웃' }));
    expect(onLogout).toHaveBeenCalledTimes(1);
  });

  it('본문은 main 하나 안에 그린다', async () => {
    renderAt('/members');

    expect(
      within(await screen.findByRole('main')).getByRole('heading', { name: '회원' }),
    ).toBeInTheDocument();
  });
});
