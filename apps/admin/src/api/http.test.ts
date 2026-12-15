import { afterEach, expect, it, vi } from 'vitest';
import { z } from 'zod';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it.each(['https://api.example.com', 'https://api.example.com/'])(
  '백엔드 주소(%s)로 쿠키를 담아 보낸다',
  async (origin) => {
    vi.resetModules();
    vi.stubEnv('VITE_API_BASE_URL', origin);
    const fetchMock = vi.fn<typeof fetch>(() =>
      Promise.resolve(Response.json({ success: true, data: 1, error: null })),
    );
    vi.stubGlobal('fetch', fetchMock);
    const { requestData } = await import('./http');

    await expect(requestData('v1/admin/me', z.number(), 'test')).resolves.toBe(1);
    const request = fetchMock.mock.calls[0]?.[0] as Request;
    expect(request.url).toBe('https://api.example.com/api/v1/admin/me');
    expect(request.credentials).toBe('include');
  },
);
