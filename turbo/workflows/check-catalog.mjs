import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// 여러 workspace가 같은 버전을 써야 하는 의존성은 버전을 직접 적지 않고 `catalog:`(pnpm-workspace.yaml)로 받음
// 모든 workspace는 같은 Node 범위(engines.node)를 선언
const CATALOG_DEPENDENCIES = new Set([
  '@babel/core',
  '@commitlint/cli',
  '@commitlint/config-conventional',
  '@rolldown/plugin-babel',
  '@storybook/react-vite',
  '@tanstack/react-query',
  '@testing-library/dom',
  '@testing-library/jest-dom',
  '@testing-library/react',
  '@testing-library/user-event',
  '@types/node',
  '@types/react',
  '@types/react-dom',
  '@vitejs/plugin-react',
  'eslint',
  'babel-plugin-react-compiler',
  'happy-dom',
  'ky',
  'react',
  'react-dom',
  'oxlint',
  'oxlint-tsgolint',
  'react-simplikit',
  'rolldown',
  'storybook',
  'typescript',
  '@typescript/native',
  'vite',
  'vitest',
]);
const NODE_ENGINE = '>=24';
const DEPENDENCY_FIELDS = ['dependencies', 'devDependencies', 'optionalDependencies'];

// 모바일 쉘은 Expo가 정한 버전을 따라 자체 pnpm-workspace.yaml로 관리(이 검사 대상 아님)
const manifests = [
  'package.json',
  ...['apps', 'packages'].flatMap((base) =>
    readdirSync(base, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && entry.name !== 'mobile-shell')
      .map((entry) => join(base, entry.name, 'package.json')),
  ),
];

const problems = [];
for (const path of manifests) {
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    continue;
  }
  for (const field of DEPENDENCY_FIELDS) {
    for (const [name, range] of Object.entries(manifest[field] ?? {})) {
      if (CATALOG_DEPENDENCIES.has(name) && range !== 'catalog:') {
        problems.push(`${path}: ${field}.${name}이 "${range}" — "catalog:"로 받아야 함`);
      }
    }
  }
  if (path !== 'package.json' && manifest.engines?.node !== NODE_ENGINE) {
    problems.push(`${path}: engines.node가 "${NODE_ENGINE}"이어야 함`);
  }
}

// Corepack이 받는 pnpm을 해시로 검증하고, 루트와 모바일 쉘이 같은 pnpm을 쓰는지 확인
const packageManagers = ['package.json', 'apps/mobile-shell/package.json'].map((path) => {
  const value = JSON.parse(readFileSync(path, 'utf8')).packageManager ?? '';
  if (!/^pnpm@\d+\.\d+\.\d+\+sha512\.[0-9a-f]{128}$/.test(value))
    problems.push(
      `${path}: packageManager가 "pnpm@<버전>+sha512.<해시>" 형태가 아님(corepack use pnpm@<버전>으로 갱신)`,
    );
  return value;
});
if (new Set(packageManagers).size > 1)
  problems.push(`루트와 apps/mobile-shell의 packageManager가 다름: ${packageManagers.join(' / ')}`);

if (problems.length > 0) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`catalog·engines·packageManager 규칙을 지킴(${manifests.length}개 package.json)`);
