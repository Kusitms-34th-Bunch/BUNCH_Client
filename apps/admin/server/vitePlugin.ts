// 로컬 개발: Vite 개발 서버의 `/api/*` 요청을 BFF로(Vercel CLI 없이 `pnpm --filter @app/admin dev` 하나로 화면과 BFF를 함께 띄움)
// 운영은 Vercel 함수 `api/[...path].ts`가 같은 `handleBffRequest`를 씀
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { handleBffRequest, type BffEnv } from './bff';

const readBody = async (request: IncomingMessage) => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
};

// Node 요청 → Web Request(주소는 Host 헤더 기준이라 `http://localhost:5173`)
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

/** 개발 서버에 BFF 연결. 환경 변수는 vite.config가 `apps/admin/.env.local` 등에서 읽어 넘김 */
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
