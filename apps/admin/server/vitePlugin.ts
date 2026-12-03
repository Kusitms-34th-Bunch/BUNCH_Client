// 로컬 개발 서버의 `/api/*`를 BFF로 연결(Vercel CLI 불필요). 운영은 `api/[...path].ts`가 같은 핸들러 사용
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { handleBffRequest, type BffEnv } from './bff';

const readBody = async (request: IncomingMessage) => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
};

const toWebRequest = async (request: IncomingMessage): Promise<Request> => {
  const url = new URL(request.url ?? '/', `http://${request.headers.host ?? 'localhost'}`);
  const headers = new Headers();
  for (const [name, value] of Object.entries(request.headers)) {
    if (value === undefined) continue;
    for (const item of Array.isArray(value) ? value : [value]) headers.append(name, item);
  }
  const method = request.method ?? 'GET';
  const body = method === 'GET' || method === 'HEAD' ? undefined : await readBody(request);
  return new Request(url, { method, headers, ...(body ? { body } : {}) });
};

const sendWebResponse = async (response: Response, target: ServerResponse) => {
  target.statusCode = response.status;
  response.headers.forEach((value, name) => {
    if (name !== 'set-cookie') target.setHeader(name, value);
  });
  const cookies = response.headers.getSetCookie();
  if (cookies.length > 0) target.setHeader('set-cookie', cookies);
  target.end(Buffer.from(await response.arrayBuffer()));
};

export const adminBffPlugin = (env: BffEnv): Plugin => ({
  name: 'admin-bff',
  configureServer(server) {
    server.middlewares.use((request, response, next) => {
      if (!request.url?.startsWith('/api/')) {
        next();
        return;
      }
      void toWebRequest(request)
        .then((webRequest) => handleBffRequest(webRequest, env))
        .then((webResponse) => sendWebResponse(webResponse, response))
        .catch(next);
    });
  },
});
