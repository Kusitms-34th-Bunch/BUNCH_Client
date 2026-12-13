// @vitest-environment node

import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET, POST } from './route';

const urls: string[] = [];

const request = (method: string, body?: FormData) =>
  new NextRequest('https://app.example.com/api/bunches/7/photos', {
    method,
    headers: { cookie: 'accessToken=token-a' },
    ...(body ? { body } : {}),
  });

const context = (bunchId: string) => ({ params: Promise.resolve({ bunchId }) });

beforeEach(() => {
  vi.stubEnv('API_BASE_URL', 'https://backend.example.com/');
  urls.length = 0;
  vi.stubGlobal(
    'fetch',
    vi.fn((input: Request | URL) => {
      urls.push(input instanceof Request ? input.url : input.toString());
      return Promise.resolve(
        new Response(
          JSON.stringify({
            success: true,
            data: { status: 'READY', photoId: 3, result: 'MERGED' },
            error: null,
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      );
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const photoForm = () => {
  const form = new FormData();
  form.append('photo', new File([new Uint8Array([1])], 'photo.jpg', { type: 'image/jpeg' }));
  form.append('uploadBatchId', 'batch-1');
  return form;
};

describe('/api/bunches/[bunchId]/photos', () => {
  it('업로드 결과를 기존과 같은 envelope(`{ photoId, result }`)으로 돌려준다', async () => {
    const response = await POST(request('POST', photoForm()), context('7'));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      success: true,
      data: { photoId: 3, result: 'MERGED' },
      error: null,
    });
    expect(urls).toEqual(['https://backend.example.com/api/v1/bunches/7/photos/presign']);
  });

  it('숫자가 아닌 번치 id는 백엔드를 부르지 않고 404', async () => {
    const response = await POST(request('POST', photoForm()), context('..'));

    expect(response.status).toBe(404);
    expect(urls).toEqual([]);
  });

  it('같은 주소의 목록 조회는 범용 프록시로 백엔드에 그대로 전달한다', async () => {
    await GET(request('GET'), context('7'));

    expect(urls).toEqual(['https://backend.example.com/api/v1/bunches/7/photos']);
  });
});
