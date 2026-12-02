/// <reference types="vitest/config" />
import { defineConfig } from 'vite';

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    // PR CI는 바뀐 파일과 관련된 테스트만 돌림(--changed). 의존성이 바뀌면 전체
    forceRerunTriggers: [
      '**/{vitest,vite}.config.*/**',
      '**/!(mobile-shell)/pnpm-lock.yaml',
      '**/pnpm-workspace.yaml',
    ],
  },
});
