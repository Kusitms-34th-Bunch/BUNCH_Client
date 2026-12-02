import { react } from '@app/lint-config';

// 같은 규칙 이름을 다른 블록이 덮어쓰므로 폴더별 블록에도 함께 넣음
const WEB_ZONE = {
  group: ['@app/design-system/web'],
  message: 'admin은 디자인 시스템의 web 구역을 import하지 않습니다.',
};
// 의존은 routes·pages·features·components → queries → api 한 방향(docs/architecture/app-structure.md admin)
const SCREEN_LAYERS = ['features', 'pages', 'routes', 'components', 'hooks'].flatMap((layer) => [
  `@/${layer}/*`,
  `**/${layer}/*`,
]);

export default [
  { ignores: ['dist/**', 'src/routeTree.gen.ts'] },
  ...react,
  {
    // web 구역은 apps/web 전용
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [WEB_ZONE],
        },
      ],
    },
  },
  {
    files: ['src/api/**/*.{ts,tsx}'],
    // 테스트는 화면·mock을 함께 써서 계층 검사에서 뺌
    ignores: ['**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            WEB_ZONE,
            {
              group: ['@/queries/*', '**/queries/*', ...SCREEN_LAYERS],
              message:
                'src/api는 요청 함수와 서버 타입만 둡니다. queries·화면 계층을 import하지 않습니다.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/queries/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            WEB_ZONE,
            {
              group: SCREEN_LAYERS,
              message:
                'src/queries는 화면 계층을 import하지 않습니다. 화면 문구·반응은 화면이 정합니다.',
            },
            {
              group: ['@app/design-system', '@app/design-system/*'],
              message:
                'src/queries는 서버 상태만 다룹니다. 실패 안내는 mutation의 meta.errorMessage로 공통 처리(src/providers/queryClient.ts)에 맡깁니다.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/routes/**/*.{ts,tsx}'],
    rules: {
      'react-refresh/only-export-components': 'off',
    },
  },
  {
    files: ['src/router.tsx'],
    rules: {
      'unused-imports/no-unused-vars': 'off',
    },
  },
];
