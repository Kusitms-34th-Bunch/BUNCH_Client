import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

// TS 문법이라 ESLint RuleTester 기본 파서 대신 oxlint로 실제 판정 확인
const plugin = fileURLToPath(new URL('../oxlint/bunch-plugin.js', import.meta.url));
// .bin 셸 스크립트 대신 JS 진입점을 node로 실행(Windows .cmd 실행 제약 회피)
const oxlint = fileURLToPath(new URL('../node_modules/oxlint/bin/oxlint', import.meta.url));

const lint = (code) => {
  const dir = mkdtempSync(join(tmpdir(), 'split-type-'));
  try {
    writeFileSync(
      join(dir, '.oxlintrc.json'),
      JSON.stringify({
        categories: { correctness: 'off' },
        jsPlugins: [plugin],
        rules: { 'bunch/no-split-type-import': 'error' },
      }),
    );
    writeFileSync(join(dir, 'a.ts'), code);
    let out = '';
    try {
      out = execFileSync(process.execPath, [oxlint, '-f', 'unix', 'a.ts'], {
        cwd: dir,
        encoding: 'utf8',
      });
    } catch (error) {
      // 실행 자체가 실패하면 원인을 그대로 드러냄
      if (typeof error.stdout !== 'string') throw error;
      out = error.stdout;
    }
    return out.split('\n').filter((line) => line.includes('no-split-type-import')).length;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

test('같은 모듈의 import type과 값 import가 나뉘면 차단', () => {
  assert.equal(
    lint(
      "import type { A } from 'x';\nimport { b } from 'x';\nexport { b };\nexport type { A };\n",
    ),
    1,
  );
});

test('합칠 수 없거나 이미 합친 import는 통과', () => {
  // type 선언끼리 중복은 import/no-duplicates 담당
  assert.equal(
    lint("import type { A } from 'x';\nimport type { B } from 'x';\nexport type { A, B };\n"),
    0,
  );
  assert.equal(lint("import { b, type A } from 'x';\nexport { b };\nexport type { A };\n"), 0);
  assert.equal(
    lint(
      "import type { A } from 'x';\nimport * as ns from 'x';\nexport { ns };\nexport type { A };\n",
    ),
    0,
  );
  assert.equal(
    lint("import type X from 'x';\nimport { b } from 'x';\nexport { b };\nexport type { X };\n"),
    0,
  );
  assert.equal(lint("import type { A } from 'x';\nimport 'x';\nexport type { A };\n"), 0);
  assert.equal(
    lint(
      "import type { A } from 'x';\nimport { b } from 'y';\nexport { b };\nexport type { A };\n",
    ),
    0,
  );
});
