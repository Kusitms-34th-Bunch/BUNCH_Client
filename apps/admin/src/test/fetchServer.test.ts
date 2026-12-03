import { afterEach, describe, expect, it, vi } from 'vitest';
import { fail, installFetchServer } from './fetchServer';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('installFetchServer', () => {
  it('경로 패턴으로 받고 data를 성공 envelope로, query·본문·params를 넘김', async () => {
    const server = installFetchServer();
    server.on('POST', 'v1/admin/reports/:id/actions', ({ params, body, searchParams }) => ({
      params,
      body,
      searchParams,
    }));
    const response = await fetch('http://localhost/api/v1/admin/reports/1030/actions?x=1', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'HIDE' }),
    });
    expect(await response.json()).toEqual({
      success: true,
      data: { params: { id: '1030' }, body: { action: 'HIDE' }, searchParams: { x: '1' } },
      error: null,
    });
    expect(server.callsTo('POST', 'v1/admin/reports/:id/actions')).toHaveLength(1);
  });

  it('나중에 등록한 흉내가 먼저, fail()은 그 상태로', async () => {
    const server = installFetchServer();
    server.on('GET', 'v1/admin/me', () => ({ username: 'a' }));
    server.on('GET', 'v1/admin/me', () => fail(401, 'BFF_UNAUTHENTICATED'));
    const response = await fetch('http://localhost/api/v1/admin/me');
    expect(response.status).toBe(401);
  });

  it('핸들러가 던지면 500으로 응답하고 unhandled에 오류와 함께 남김', async () => {
    const server = installFetchServer();
    server.on('GET', 'v1/admin/me', () => {
      throw new Error('픽스처 실수');
    });
    const response = await fetch('http://localhost/api/v1/admin/me');
    expect(response.status).toBe(500);
    expect(server.unhandled[0]).toContain('픽스처 실수');
  });

  it('핸들러가 undefined를 돌려주면(픽스처 조회 실수) 성공으로 감싸지 않고 unhandled에 남김', async () => {
    const server = installFetchServer();
    server.on('GET', 'v1/admin/me', () => undefined);
    const response = await fetch('http://localhost/api/v1/admin/me');
    expect(response.status).toBe(500);
    expect(server.unhandled[0]).toContain('undefined');
  });

  it('흉내 없는 요청은 500으로 응답하고 unhandled에 남김', async () => {
    const server = installFetchServer();
    const response = await fetch('http://localhost/api/v1/admin/spots');
    expect(response.status).toBe(500);
    expect(server.unhandled).toEqual(['GET v1/admin/spots']);
  });
});
