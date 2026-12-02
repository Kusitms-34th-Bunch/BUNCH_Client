// web import 경계(oxlint JS 플러그인). 경계 기준은 docs/architecture/domain-ownership.md·app-structure.md·data-layer.md·api-boundary.md
// oxlint 정규식은 look-ahead가 없고 override에 ignores가 없어 규칙 하나로 판정(결정 037)
import { matchesGlob, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB_ROOT = fileURLToPath(new URL('..', import.meta.url));

// feature끼리 내부 파일 직접 import 금지. 기존 사용처만 예외로 두고 shared로 옮기며 줄임(새 예외 추가 금지)
// 개수 상한은 scripts/check-feature-exceptions.mjs가 이 목록과 맞춰 검사
export const FEATURE_IMPORT_EXCEPTIONS = {
  bundle: ['photo-box'],
  'bunch-home': ['bundle'],
};
// 예외 feature가 가져와도 되는 모듈(공개 목록). 목록 밖 내부 경로는 막음, 새 모듈을 넣기보다 shared로 옮기기
const FEATURE_PUBLIC_MODULES = {
  'photo-box': [
    'components/MemberFilter',
    'components/NoBunch',
    'components/PhotoActionMenu',
    'components/PhotoBoxEmpty',
    'components/PhotoCell',
    'components/PhotoDetailMenu',
    'components/PhotoDragSelect',
    'components/PhotoViewerSwiper',
    'components/UndatedPhotos',
    'constants/messages',
    'constants/paths',
    'contexts/PhotoSelectionContext',
    'hooks/usePhotoBox',
    'hooks/usePhotoViewer',
  ],
  bundle: ['queries/bundles'],
};
// 테스트(*.test·testing/)에서만 더 허용하는 모듈
const FEATURE_TEST_MODULES = {
  'photo-box': ['fixtures/photoBox.fixture'],
  bundle: ['api/bundles'],
};

const MESSAGES = {
  feature:
    '다른 feature의 내부 파일은 import하지 않습니다. 공통 부분은 shared로 옮기거나 route에서 조합합니다(예외 feature는 lint/import-boundaries.mjs FEATURE_PUBLIC_MODULES만).',
  serverOnly: 'shared/api/server는 서버 전용입니다. 브라우저 코드는 bffApi로 BFF를 거칩니다.',
  routeFixture: 'route에서 fixture를 import하지 않습니다. 서버 응답을 받는 화면 컴포넌트를 씁니다.',
  sharedNoFeature: 'shared는 feature·route를 import하지 않습니다. 필요한 값은 인자로 받습니다.',
  adminZone: 'web은 디자인 시스템의 admin 구역을 import하지 않습니다.',
  queryDefinition:
    'query 정의(queryOptions)·mutation·캐시 조작은 feature의 queries/(공용은 shared/query/)에 둡니다.',
  wireId:
    '서버 숫자 ID 변환(toWireId)은 api/의 요청 함수 안에서만 합니다. 화면·hook·query는 문자열 id를 넘기고, 요청 여부 판단은 isWireId로 합니다.',
  apiReact: 'api/의 요청 함수는 React에 의존하지 않습니다.',
  apiQuery: 'api/의 요청 함수는 TanStack Query에 의존하지 않습니다(queries/에 둡니다).',
  apiRoute: 'api/의 요청 함수는 route에 의존하지 않습니다.',
  apiUi: 'api/의 요청 함수는 UI(toast 등)에 의존하지 않습니다.',
};

const SERVER_ONLY = ['@/shared/api/server'];
const QUERY_DEFINITION_FILES = [
  'src/features/**/queries/**',
  'src/shared/query/**',
  'src/shared/providers/QueryProvider.tsx',
];
const TANSTACK_DEFINITIONS = new Set([
  'QueryClient',
  'QueryClientProvider',
  'infiniteQueryOptions',
  'mutationOptions',
  'queryOptions',
  'useMutation',
  'useQueryClient',
]);
const API_PATHS = {
  react: 'apiReact',
  '@tanstack/react-query': 'apiQuery',
  'next/navigation': 'apiRoute',
  '@app/design-system': 'apiUi',
};

const matches = (path, globs) => globs.some((glob) => matchesGlob(path, glob));
// ESLint group(gitignore)처럼 경로 자체나 상위 경로가 맞으면 하위 모듈까지 막음
const underAny = (source, globs) => {
  const parts = source.split('/');
  return parts.some((_, i) => matches(parts.slice(0, i + 1).join('/'), globs));
};

const featureAllowed = (feature, source, isTest) => {
  const rest = source.slice('@/features/'.length);
  if (rest === feature || (rest.startsWith(`${feature}/`) && !rest.includes('..'))) return true;
  return (FEATURE_IMPORT_EXCEPTIONS[feature] ?? []).some((name) =>
    [...(FEATURE_PUBLIC_MODULES[name] ?? []), ...(isTest ? (FEATURE_TEST_MODULES[name] ?? []) : [])]
      .map((module) => `${name}/${module}`)
      .includes(rest),
  );
};

/**
 * 파일 하나의 import 하나를 판정해 어긴 경계의 메시지 키 목록 반환
 * @param {string} file web 루트 기준 경로(`src/...`)
 * @param {string} source import 경로
 * @param {{ name: string, type: boolean }[] | null} specifiers 가져오는 이름(`*`는 네임스페이스·export *, 빈 배열은 부수 효과 import)
 * @param {boolean} typeOnly `import type` 선언 여부
 */
export function checkImport(file, source, specifiers, typeOnly) {
  if (!file.startsWith('src/')) return [];
  const isTest = /\.test\.tsx?$/.test(file);
  const found = [];
  const feature = /^src\/features\/([^/]+)\//.exec(file)?.[1];
  if (feature) {
    const isTestModule = isTest || file.startsWith(`src/features/${feature}/testing/`);
    if (source.startsWith('@/features/') && !featureAllowed(feature, source, isTestModule))
      found.push('feature');
    if (underAny(source, SERVER_ONLY)) found.push('serverOnly');
  }
  if (file.startsWith('src/app/') && !isTest && underAny(source, ['@/features/*/fixtures']))
    found.push('routeFixture');
  if (file.startsWith('src/shared/')) {
    if (underAny(source, ['@/features/*', '@/app/*'])) found.push('sharedNoFeature');
    if (!file.startsWith('src/shared/api/server/') && underAny(source, SERVER_ONLY))
      found.push('serverOnly');
  }
  if (!matches(file, QUERY_DEFINITION_FILES)) {
    if (underAny(source, ['@app/design-system/admin'])) found.push('adminZone');
    const named = specifiers ?? [];
    if (
      source === '@tanstack/react-query' &&
      !typeOnly &&
      named.some((s) => !s.type && (s.name === '*' || TANSTACK_DEFINITIONS.has(s.name)))
    )
      found.push('queryDefinition');
  }
  if (
    !/(^|\/)api\//.test(file.slice('src/'.length)) &&
    !isTest &&
    !file.startsWith('src/mocks/') &&
    /shared\/api\/client\/ids$/.test(source) &&
    (specifiers ?? []).some((s) => s.name === 'toWireId' || s.name === 'requireWireId')
  )
    found.push('wireId');
  if (/^src\/features\/.+\/api\//.test(file) && API_PATHS[source]) found.push(API_PATHS[source]);
  return [...new Set(found)];
}

const specifiersOf = (node) => {
  // export * 는 모든 이름을 내보내 네임스페이스 import와 같은 취급
  if (node.type === 'ExportAllDeclaration')
    return [{ name: '*', type: node.exportKind === 'type' }];
  if (!node.specifiers?.length) return node.type === 'ImportDeclaration' ? [] : null;
  return node.specifiers.map((s) => ({
    name:
      s.type === 'ImportNamespaceSpecifier'
        ? '*'
        : s.type === 'ImportDefaultSpecifier'
          ? 'default'
          : ((s.imported ?? s.local).name ?? (s.imported ?? s.local).value),
    type: s.importKind === 'type' || s.exportKind === 'type',
  }));
};

/** @type {import('eslint').Rule.RuleModule} */
const importBoundaries = {
  meta: {
    type: 'problem',
    docs: { description: 'web import 경계' },
    messages: MESSAGES,
    schema: [],
  },
  create(context) {
    const file = relative(WEB_ROOT, context.filename).split(sep).join('/');
    const visit = (node) => {
      if (!node.source) return;
      const typeOnly = node.importKind === 'type' || node.exportKind === 'type';
      for (const messageId of checkImport(file, node.source.value, specifiersOf(node), typeOnly))
        context.report({ node: node.source, messageId });
    };
    return {
      ImportDeclaration: visit,
      ExportNamedDeclaration: visit,
      ExportAllDeclaration: visit,
    };
  },
};

export default {
  meta: { name: 'web' },
  rules: { 'import-boundaries': importBoundaries },
};
