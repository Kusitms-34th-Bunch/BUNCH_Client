import '@testing-library/jest-dom/vitest';
import { configure, render } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { OverlayProvider } from 'overlay-kit';
import { createElement } from 'react';
import { afterAll, afterEach, beforeAll, beforeEach } from 'vitest';
import { mockDb } from './src/mocks/db';
import { resetPhotoUploads } from './src/mocks/handlers/photos';
import { resetIdempotency } from './src/mocks/lib/idempotency';
import { server } from './src/mocks/server';

// findBy·waitFor 기본 대기 1초는 동시 실행 부하에서 넘칠 수 있어 3초(통과하는 테스트는 그대로 빨리 끝남)
configure({ asyncUtilTimeout: 3000 });

// 번들 제목 CRDT의 wasm 파일 받기(titleCrdt.ts): 테스트 fetch는 file 주소를 못 받아 디스크에서 읽음
// happy-dom의 Response는 WebAssembly가 받지 않아 바이트를 그대로 돌려줌(wasm 초기화가 바이트로 컴파일)
const baseFetch = globalThis.fetch;
globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'object' && 'url' in input ? input.url : String(input);
  if (!url.startsWith('file:')) return baseFetch(input, init);
  return Promise.resolve(readFileSync(fileURLToPath(url)));
}) as typeof fetch;

// 테스트는 가짜 서버(MSW) 위에서 도는 환경이라 가짜 서버 전용 구현(편집권 통로 등)을 켬
process.env.NEXT_PUBLIC_API_MOCKING = 'enabled';

// handler가 없는 요청은 실제 네트워크로 나가지 않고 테스트 실패 처리
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
// 테스트 간 영향 차단을 위한 handler 덮어쓰기, 가짜 DB, 멱등 키 초기화
afterEach(() => {
  server.resetHandlers();
  mockDb.reset();
  resetIdempotency();
  resetPhotoUploads();
  // 화면이 history 항목에 적어 둔 값(번들 탭·콕 칩·스크롤 위치)이 다음 테스트로 새지 않게 비움(DOM 환경만)
  if (typeof window !== 'undefined') window.history.replaceState(null, '');
});
afterAll(() => server.close());
// `overlay.open`으로 여는 시트·대화상자를 그리는 자리(앱의 layout과 같은 역할)
// 서버 코드 테스트(node 환경)에는 DOM이 없어 건너뜀
beforeEach(() => {
  if (typeof document !== 'undefined') render(createElement(OverlayProvider));
});
