import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    environment: 'happy-dom',
    globals: true,
    setupFiles: ['./vitest.setup.ts'],
    // 여러 패키지 테스트를 동시에 돌리면(verify·turbo) CPU가 모자라 기본 5초를 넘길 수 있음(web과 같은 기준)
    testTimeout: 15_000,
    // PR CI는 바뀐 파일과 import로 이어진 테스트만 돌림(--changed). 테스트가 import하지 않는 설정이 바뀌면 전체
    forceRerunTriggers: [
      '**/{vitest,vite}.config.*/**',
      '**/vitest.setup.*',
      '**/tsconfig*.json',
      '**/!(mobile-shell)/pnpm-lock.yaml',
      '**/pnpm-workspace.yaml',
      // 테스트가 import 없이 파일로 읽어 변경 감지에 잡히지 않음
      '**/src/app/globals.css',
      '**/tokens/tokens.css',
    ],
  },
});
