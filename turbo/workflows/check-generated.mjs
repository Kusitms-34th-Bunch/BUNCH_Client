import { spawnSync } from 'node:child_process';

const checks = [
  {
    name: 'Design-system icons',
    command: ['--filter', '@app/design-system', 'run', 'icons:check'],
  },
  {
    name: 'Design-system barrel exports',
    command: ['--filter', '@app/design-system', 'run', 'gen:index:check'],
  },
  {
    name: 'Web feature component barrels',
    bin: process.execPath,
    command: ['turbo/workflows/gen-feature-barrels.mjs', '--check'],
  },
  {
    name: 'Design-system component structure',
    bin: process.execPath,
    command: ['turbo/workflows/check-ds-components.mjs'],
  },
];

const pnpmCommand = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';

for (const { name, bin = pnpmCommand, command } of checks) {
  console.log(`Checking ${name}...`);

  const result = spawnSync(bin, command, { stdio: 'inherit' });

  if (result.error) {
    throw result.error;
  }

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

console.log('Generated files are up to date.');
