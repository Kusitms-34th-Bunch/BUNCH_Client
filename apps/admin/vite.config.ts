/// <reference types="vitest/config" />
import babel from '@rolldown/plugin-babel';
import tailwindcss from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import { adminBffPlugin } from './server/vitePlugin';

export default defineConfig(({ mode }) => {
  // 로컬 BFF: 서버 전용 변수(API_BASE_URL·KAKAO_REST_API_KEY)는 브라우저 번들에 넣지 않고 개발 서버에서만 씀
  const serverEnv = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [
      adminBffPlugin({
        apiBaseUrl: serverEnv.API_BASE_URL,
        kakaoRestApiKey: serverEnv.KAKAO_REST_API_KEY,
      }),
      tanstackRouter({ target: 'react', autoCodeSplitting: true }),
      react(),
      babel({ presets: [reactCompilerPreset()] }),
      tailwindcss(),
    ],
    preview: {
      port: 5173,
      strictPort: true,
    },
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
        '@api': fileURLToPath(new URL('./src/api', import.meta.url)),
        '@components': fileURLToPath(new URL('./src/components', import.meta.url)),
        '@hooks': fileURLToPath(new URL('./src/hooks', import.meta.url)),
        '@lib': fileURLToPath(new URL('./src/lib', import.meta.url)),
        '@pages': fileURLToPath(new URL('./src/pages', import.meta.url)),
      },
    },
    server: {
      port: 5173,
      strictPort: true,
    },
    test: {
      environment: 'happy-dom',
      globals: true,
      setupFiles: ['./vitest.setup.ts'],
      // PR CI는 바뀐 파일과 관련된 테스트만 돌림(--changed). 테스트가 import하지 않는 것(setup·의존성·tsconfig)이 바뀌면 전체
      forceRerunTriggers: [
        '**/{vitest,vite}.config.*/**',
        '**/vitest.setup.*',
        '**/tsconfig*.json',
        '**/!(mobile-shell)/pnpm-lock.yaml',
        '**/pnpm-workspace.yaml',
      ],
    },
  };
});
