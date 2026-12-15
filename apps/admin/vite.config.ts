/// <reference types="vitest/config" />
import babel from '@rolldown/plugin-babel';
import tailwindcss from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import { adminBffPlugin } from './server/vitePlugin';

export default defineConfig(({ mode }) => {
  // 서버 전용 변수는 브라우저 번들에 넣지 않고 로컬 BFF에서만 사용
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
      // 개발자의 .env.local이 테스트 결과를 바꾸지 않게 고정
      env: { VITE_API_BASE_URL: '', VITE_KAKAO_JS_KEY: 'test-key' },
      setupFiles: ['./vitest.setup.ts'],
      // PR CI의 --changed는 import 관계만 봐서 setup·의존성·tsconfig 변경 때는 전체 실행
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
