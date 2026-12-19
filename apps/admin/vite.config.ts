/// <reference types="vitest/config" />
import babel from '@rolldown/plugin-babel';
import tailwindcss from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';

const ROOT = fileURLToPath(new URL('.', import.meta.url));

/**
 * 로컬 서버(dev·preview)만 쓰는 `/api` 전달. 빌드 결과에는 들어가지 않음
 * localhost와 개발 백엔드는 서로 다른 사이트라 바로 부르면 브라우저가 인증 쿠키를 싣지 않음
 */
const apiProxy = (target: string) => ({
  // Domain을 지워야 브라우저가 쿠키를 localhost 것으로 저장
  '^/api/': { target, changeOrigin: true, cookieDomainRewrite: '' },
});

export default defineConfig(({ mode }) => {
  const { API_BASE_URL: apiTarget } = loadEnv(mode, ROOT, 'API_BASE_URL');

  return {
    plugins: [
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
      proxy: apiTarget ? apiProxy(apiTarget) : {},
    },
    test: {
      environment: 'happy-dom',
      globals: true,
      // 개발자의 .env.local이 테스트 결과를 바꾸지 않게 고정
      env: { VITE_API_BASE_URL: '', VITE_KAKAO_JS_KEY: 'test-key', VITE_FEEDBACK_ENDPOINT: '' },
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
