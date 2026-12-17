// guard-rules.mjs의 git·주석 규칙 확인. 실행: node --test .claude/hooks/guard-rules.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const hook = fileURLToPath(new URL('./guard-rules.mjs', import.meta.url));

function isDenied(command, cwd) {
  const result = spawnSync('node', [hook], {
    input: JSON.stringify({ tool_name: 'Bash', cwd, tool_input: { command } }),
    encoding: 'utf8',
  });

  return result.stdout.includes('"permissionDecision":"deny"');
}

const denied = [
  'git push --force origin feat',
  'git push -f origin feat',
  'git push -fu origin feat',
  'git push origin +feat',
  'git push origin main',
  'git push origin HEAD:main',
  'git push --force-with-lease origin main',
  'git commit --no-verify -m "fix: x"',
  'git commit -nm "fix: x"',
  'git push --no-verify',
  'HUSKY=0 git commit -m "fix: x"',
  'git add .',
  'git add -A',
  'git add --all',
  'git add -u',
  'git add *',
  'git -C apps/web add .',
  'pnpm lint && git add -A',
  'git commit -a -m "fix: x"',
  'git commit -am "fix: x"',
  'git reset --hard HEAD~1',
  'git clean -fd',
  'git checkout .',
  'git checkout -- .',
  'git checkout -f main',
  'git restore .',
  'git stash pop',
  'git stash drop',
  'git branch -D old-branch',
  'npm install',
  'git commit -m "fix: x" -m "Co-Authored-By: Claude <noreply@anthropic.com>"',
  'git commit -m "$(cat <<\'EOF\'\nfix: x\n\nCo-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>\nEOF\n)"',
  'gh pr create --title "[Fix] x" --body "🤖 Generated with [Claude Code](https://claude.com/claude-code)"',
];

const allowed = [
  'git status --short',
  'git diff',
  'git log --oneline -5',
  'git add apps/web/src/app/page.tsx',
  'git add -- docs/workflows/ci.md',
  'git add -p',
  'git commit -m "fix: add . to docs"',
  'git commit -m "docs: git add -A와 --no-verify는 금지"',
  'git commit -m "docs: Co-Authored-By 등 AI 출처 문구 금지 규칙 추가"',
  'git commit -m "docs: x" -m "Co-Authored-By: 홍길동 <hong@example.com>"',
  'git commit -m "$(cat <<\'EOF\'\nfix: x\n\ngit add -A\nEOF\n)"',
  'git push -u origin 12-feat/login-page',
  'git push --force-with-lease origin 12-feat/login-page',
  'git restore --staged .',
  'git restore docs/workflows/ci.md',
  'git checkout -b 12-feat/login-page',
  'git switch -c 12-feat/login-page',
  'git stash',
  'git stash list',
  'git stash apply',
  'git branch -d merged-branch',
  'pnpm verify',
  'pnpm --filter @app/web test',
];

for (const command of denied) {
  test(`막는다: ${command.split('\n')[0]}`, () => {
    assert.equal(isDenied(command), true);
  });
}

for (const command of allowed) {
  test(`허용한다: ${command.split('\n')[0]}`, () => {
    assert.equal(isDenied(command), false);
  });
}

test('gh pr create만 사용자 확인을 요청한다', () => {
  // CI에서 돌아도 로컬 세션 기준으로 확인
  const isAsked = (command, githubActions = 'false') =>
    spawnSync('node', [hook], {
      input: JSON.stringify({ tool_name: 'Bash', tool_input: { command } }),
      encoding: 'utf8',
      env: { ...process.env, GITHUB_ACTIONS: githubActions },
    }).stdout.includes('"permissionDecision":"ask"');

  assert.equal(isAsked('gh pr create --base develop --title "[Docs] x" --body-file pr.md'), true);
  assert.equal(isAsked('git push -u origin 12-feat/x && gh pr create --fill'), true);
  assert.equal(isAsked('gh -R o/r pr create --fill'), true);
  assert.equal(isAsked('gh pr --repo o/r create --fill'), true);
  assert.equal(isAsked('/opt/homebrew/bin/gh pr create --fill'), true);
  assert.equal(isAsked('gh pr view 12'), false);
  assert.equal(isAsked('git commit -m "docs: gh pr create 전 확인 안내"'), false);
  assert.equal(isAsked("cat <<'EOF' > note.md\ngh pr create\nEOF"), false);
  // 차단 규칙 우선
  assert.equal(isAsked('git push --force origin x && gh pr create --fill'), false);
  assert.equal(isDenied('git push --force origin x && gh pr create --fill'), true);
  // GitHub Actions에는 확인할 사람이 없어 건너뜀
  assert.equal(isAsked('gh pr create --base develop --fill', 'true'), false);
});

test('저장소 어디서나 pnpm을 허용하고 npm·yarn은 막는다', () => {
  assert.equal(isDenied('pnpm install', '/repo/apps/web'), false);
  assert.equal(isDenied('pnpm --filter @app/web test', '/repo'), false);
  assert.equal(isDenied('pnpm test', '/repo/apps/mobile-shell'), false);
  assert.equal(isDenied('npm install', '/repo'), true);
  assert.equal(isDenied('yarn install', '/repo/apps/mobile-shell'), true);
  assert.equal(isDenied('npx eslint .', '/repo'), true);
  assert.equal(isDenied('cd apps/web && yarn test', '/repo'), true);
});

function isEditDenied(filePath, newString) {
  const result = spawnSync('node', [hook], {
    input: JSON.stringify({
      tool_name: 'Edit',
      tool_input: { file_path: filePath, new_string: newString },
    }),
    encoding: 'utf8',
  });

  return result.stdout.includes('"permissionDecision":"deny"');
}

const deniedComments = [
  ['a.ts', '// 화면을 먼저 옮긴다'],
  ['a.tsx', '/** 항목이 없는 탭은 숨긴다 */'],
  ['a.ts', ' * 쉘에서도 막는다.'],
  ['a.css', '/* 그림자를 줄였다 */'],
  ['a.tsx', '{/* 임시 진입점을 숨긴다 */}'],
  ['a.ts', 'reset(); // 값을 비운다'],
  ['a.ts', '// 연타를 막는다(iOS)'],
  ['a.ts', "const marker = '@generated';\n// 생성 표시를 찾는다"],
];

const allowedComments = [
  ['a.ts', '// 화면 이동 뒤 비움(한 프레임 깜빡임 방지)'],
  ['a.tsx', '/** 항목이 없는 탭은 숨김 */'],
  ['a.ts', "const label = '저장했다';"],
  ['a.md', '// 문서 예시는 검사하지 않는다'],
  ['src/index.ts', '// @generated — run `yarn gen:index`\n// 공개 컴포넌트만 내보낸다'],
];

for (const [filePath, newString] of deniedComments) {
  test(`막는다(주석): ${newString}`, () => {
    assert.equal(isEditDenied(filePath, newString), true);
  });
}

for (const [filePath, newString] of allowedComments) {
  test(`허용한다(주석): ${newString.split('\n')[0]}`, () => {
    assert.equal(isEditDenied(filePath, newString), false);
  });
}
