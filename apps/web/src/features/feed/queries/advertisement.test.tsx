import { renderHook, waitFor } from '@testing-library/react';
import { http } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { fail, ok } from '@/mocks/lib/envelope';
import { server } from '@/mocks/server';
import { createQueryWrapper, createTestQueryClient } from '@/shared/query/testing';
import { useAdRecords } from './advertisement';

let requests: string[];
beforeEach(() => {
  requests = [];
  server.use(
    http.post('/api/feed/advertisements/:id/:kind', ({ params }) => {
      requests.push(`${String(params.kind)} ${String(params.id)}`);
      return params.id === '404' ? fail(404, 'RESOURCE_001') : ok(null);
    }),
  );
});

const setup = () =>
  renderHook(() => useAdRecords(), { wrapper: createQueryWrapper(createTestQueryClient()) }).result;

describe('useAdRecords', () => {
  it('노출은 같은 화면에서 광고마다 한 번만, 클릭은 누를 때마다 보낸다', async () => {
    const records = setup();
    records.current.seen('71');
    records.current.seen('71');
    records.current.seen('72');
    records.current.clicked('71');
    records.current.clicked('71');

    await waitFor(() => expect(requests).toHaveLength(4));
    expect([...requests].sort()).toEqual([
      'clicks 71',
      'clicks 71',
      'impressions 71',
      'impressions 72',
    ]);
  });

  it('실패해도 한 번만 보내고 다시 보내지 않는다', async () => {
    const records = setup();
    records.current.seen('404');
    await waitFor(() => expect(requests).toEqual(['impressions 404']));
    // 재시도 없이 그대로
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(requests).toEqual(['impressions 404']);
  });
});
