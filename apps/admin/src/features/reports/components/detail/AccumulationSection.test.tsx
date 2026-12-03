import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { Accumulation } from '@/api/reports/types';
import { AccumulationSection, type AccumulationSectionProps } from './AccumulationSection';

const ACCUMULATION: Accumulation = {
  count: 5,
  selfDeletedCount: 0,
  recent: [
    { at: '2026-10-29T12:10:00Z', label: '연남동 디저트 투어', action: 'deleted', memo: null },
  ],
  moreCount: 2,
};

// 링크가 주소를 만들 수 있게 /members route를 둔 라우터에 그림
const renderSection = async (props: Partial<AccumulationSectionProps> = {}) => {
  const rootRoute = createRootRoute();
  const indexRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/',
    component: () => (
      <AccumulationSection kind="bunch" accumulation={ACCUMULATION} contentWord="번들" {...props} />
    ),
  });
  const membersRoute = createRoute({ getParentRoute: () => rootRoute, path: '/members' });
  const router = createRouter({
    routeTree: rootRoute.addChildren([indexRoute, membersRoute]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });
  render(<RouterProvider router={router} />);
  await screen.findByRole('heading', { name: /누적 신고/ });
  return router;
};

afterEach(cleanup);

describe('AccumulationSection', () => {
  it('번치 ID가 있으면 「외 N건 더보기」가 회원・번치 관리의 그 번치 신고 내역으로 연결된다', async () => {
    const router = await renderSection({ moreBunchId: '24' });

    fireEvent.click(screen.getByRole('link', { name: /외 2건 더보기/ }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/members'));
    expect(router.state.location.search).toEqual({ tab: 'bunches', open: '24', view: 'reports' });
  });

  it('작성자 누적에는 번치 ID가 있어도 더보기 링크를 두지 않는다', async () => {
    await renderSection({ kind: 'author', contentWord: '댓글', moreBunchId: '24' });

    expect(screen.getByRole('heading', { name: /작성자 누적 신고/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /더보기/ })).toBeNull();
  });
});
