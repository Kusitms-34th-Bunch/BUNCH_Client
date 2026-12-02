import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkImport } from './import-boundaries.mjs';

const named = (...names) => names.map((name) => ({ name, type: false }));

test('feature는 자기 feature와 예외 공개 모듈만 import', () => {
  assert.deepEqual(
    checkImport('src/features/feed/a.ts', '@/features/feed/x', named('x'), false),
    [],
  );
  assert.deepEqual(
    checkImport(
      'src/features/feed/a.ts',
      '@/features/photo-box/hooks/usePhotoBox',
      named('a'),
      false,
    ),
    ['feature'],
  );
  assert.deepEqual(
    checkImport('src/features/feed/a.ts', '@/features/feed/../bundle/x', null, false),
    ['feature'],
  );
  assert.deepEqual(
    checkImport(
      'src/features/bundle/a.ts',
      '@/features/photo-box/components/MemberFilter',
      null,
      false,
    ),
    [],
  );
  assert.deepEqual(
    checkImport(
      'src/features/bundle/a.ts',
      '@/features/photo-box/fixtures/photoBox.fixture',
      null,
      false,
    ),
    ['feature'],
  );
  assert.deepEqual(
    checkImport(
      'src/features/bundle/a.test.ts',
      '@/features/photo-box/fixtures/photoBox.fixture',
      null,
      false,
    ),
    [],
  );
});

test('서버 전용·shared·route 경계', () => {
  assert.deepEqual(checkImport('src/features/feed/a.ts', '@/shared/api/server/x', null, false), [
    'serverOnly',
  ]);
  assert.deepEqual(
    checkImport('src/shared/api/server/a.ts', '@/shared/api/server/x', null, false),
    [],
  );
  assert.deepEqual(checkImport('src/shared/a.ts', '@/features/feed/x', null, false), [
    'sharedNoFeature',
  ]);
  assert.deepEqual(checkImport('src/app/page.tsx', '@/features/feed/fixtures/x', null, false), [
    'routeFixture',
  ]);
  assert.deepEqual(
    checkImport('src/app/page.test.tsx', '@/features/feed/fixtures/x', null, false),
    [],
  );
});

test('query 정의·admin 구역·toWireId·api 의존', () => {
  assert.deepEqual(
    checkImport(
      'src/features/feed/a.ts',
      '@tanstack/react-query',
      [{ name: '*', type: false }],
      false,
    ),
    ['queryDefinition'],
  );
  assert.deepEqual(
    checkImport('src/features/feed/a.tsx', '@tanstack/react-query', named('useMutation'), false),
    ['queryDefinition'],
  );
  assert.deepEqual(
    checkImport(
      'src/features/feed/a.tsx',
      '@tanstack/react-query',
      [{ name: 'QueryClient', type: true }],
      false,
    ),
    [],
  );
  assert.deepEqual(
    checkImport(
      'src/features/feed/queries/a.ts',
      '@tanstack/react-query',
      named('useMutation'),
      false,
    ),
    [],
  );
  assert.deepEqual(checkImport('src/shared/a.ts', '@app/design-system/admin', null, false), [
    'adminZone',
  ]);
  assert.deepEqual(
    checkImport('src/features/feed/a.ts', '@/shared/api/client/ids', named('toWireId'), false),
    ['wireId'],
  );
  assert.deepEqual(
    checkImport('src/features/feed/api/a.ts', '@/shared/api/client/ids', named('toWireId'), false),
    [],
  );
  assert.deepEqual(checkImport('src/features/feed/api/a.ts', 'react', named('useState'), false), [
    'apiReact',
  ]);
});
