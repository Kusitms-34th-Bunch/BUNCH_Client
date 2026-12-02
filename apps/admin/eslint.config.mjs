import { react } from '@app/lint-config';

// 같은 규칙 이름을 다른 블록이 덮어쓰므로 폴더별 블록에도 함께 넣음
const WEB_ZONE = {
  group: ['@app/design-system/web'],
  message: 'admin은 디자인 시스템의 web 구역을 import하지 않습니다.',
};
// 도메인 폴더(src/api/<도메인>/)에서 의존은 화면 → queries·keys → api·types·fake* 한 방향(docs/architecture/app-structure.md admin)
const SCREEN_LAYERS = ['features', 'pages', 'routes', 'components', 'hooks'].flatMap((layer) => [
  `@/${layer}/*`,
  `**/${layer}/*`,
]);
const DESIGN_SYSTEM = ['@app/design-system', '@app/design-system/*'];
// 테스트는 화면·mock을 함께 써서 계층 검사에서 뺌
const TESTS = ['**/*.test.{ts,tsx}'];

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
    // src/api 기본: 어떤 파일이든 화면·디자인 시스템을 모름(아래 블록이 파일 종류별로 더 좁힘)
    files: ['src/api/**/*.{ts,tsx}'],
    ignores: TESTS,
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            WEB_ZONE,
            {
              group: [...SCREEN_LAYERS, ...DESIGN_SYSTEM],
              message: 'src/api는 화면 계층과 디자인 시스템을 import하지 않습니다.',
            },
          ],
        },
      ],
    },
  },
  {
    // 요청 함수·서버 타입·가짜 요청: React Query·queries·화면을 모름(API가 나오면 api.ts 본문만 바꿈)
    files: ['src/api/**/api.ts', 'src/api/**/types.ts', 'src/api/**/fake*.ts'],
    ignores: TESTS,
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            WEB_ZONE,
            {
              group: ['@tanstack/*', '**/queries', '**/keys', ...SCREEN_LAYERS, ...DESIGN_SYSTEM],
              message:
                'api·types·fake 파일은 요청 함수와 서버 계약만 둡니다. React Query·queries·keys·화면을 import하지 않습니다.',
            },
          ],
        },
      ],
    },
  },
  {
    // query key·queryOptions·mutation: 서버 상태만, 화면을 모름
    files: ['src/api/**/queries.ts', 'src/api/**/keys.ts'],
    ignores: TESTS,
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            WEB_ZONE,
            {
              group: SCREEN_LAYERS,
              message:
                'queries·keys는 화면 계층을 import하지 않습니다. 화면 문구·반응은 화면이 정합니다.',
            },
            {
              group: DESIGN_SYSTEM,
              message:
                'queries는 서버 상태만 다룹니다. 실패 안내는 mutation의 meta.errorMessage로 공통 처리(src/providers/queryClient.ts)에 맡깁니다.',
            },
          ],
        },
      ],
    },
  },
  {
    // 화면은 서버 상태를 queries로만 받음(요청 함수·가짜 요청을 직접 부르면 캐시를 건너뜀)
    files: ['src/{features,pages,routes,components,hooks}/**/*.{ts,tsx}'],
    ignores: TESTS,
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            WEB_ZONE,
            {
              group: [
                '@/api/*/api',
                '@/api/*/fake*',
                '@/api/fake',
                '@/api/*/keys',
                '**/api/*/api',
                '**/api/*/fake*',
                '**/api/fake',
                '**/api/*/keys',
              ],
              message:
                '화면은 요청 함수·가짜 요청·query key를 직접 쓰지 않고 src/api/<도메인>/queries.ts의 options·hook과 types.ts를 씁니다.',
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
