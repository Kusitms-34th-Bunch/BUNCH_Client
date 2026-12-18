import { readFileSync } from 'node:fs';

let payload;

try {
  payload = JSON.parse(readFileSync(0, 'utf8'));
} catch {
  process.exit(0);
}

const toolName = payload.tool_name ?? '';
const toolInput = payload.tool_input ?? {};
const filePath = toolInput.file_path ?? '';
const content = toolInput.new_string ?? toolInput.content ?? toolInput.command ?? '';
const isCodeFile = /\.(ts|tsx|js|jsx)$/.test(filePath);
const isTestFile = /\.(test|spec)\.(ts|tsx|js|jsx)$/.test(filePath);
const isGeneratedFile = /(^|\/)generated\//.test(filePath);

function deny(reason) {
  console.log(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: reason,
      },
    }),
  );
  process.exit(0);
}

if (isCodeFile && !isTestFile && content.includes('console.log')) {
  deny('디버그 로그를 제거하고 구조화된 오류 처리를 사용하세요.');
}

if (isCodeFile && !isGeneratedFile && /:\s*any([^A-Za-z]|$)|<any>|as any/.test(content)) {
  deny('명시적 any 대신 구체적인 타입 또는 unknown을 사용하세요.');
}

// docs/conventions/coding.md의 주석 명사형 끝맺음 조기 경고(생성기 출력 제외, 최종 검사는 oxlint bunch/comment-noun-ending)
// 줄 앞·JSX·코드 뒤 주석에서 한글 뒤 `다`로 끝나는 줄(괄호 덧붙임 포함) 차단. `바다` 같은 명사 오탐은 감수
const isCommentCheckableFile = /\.(ts|tsx|js|jsx|css)$/.test(filePath);
const sentenceFormComment =
  /(^\s*(\/\*+|\*|\{\/\*)|(^|\s)\/\/).*[가-힣]다\s*(\([^)]*\))?\.?\s*(\*\/\}?)?\s*$/;
const isGeneratedContent = /^\s*\/\/\s*@generated/m.test(content);

if (isCommentCheckableFile && !isGeneratedFile && !isGeneratedContent) {
  const offendingLine = content.split('\n').find((line) => sentenceFormComment.test(line));
  if (offendingLine) {
    deny(
      `주석은 명사형으로 끝내세요(예: ~처리, ~방지, ~적용, docs/conventions/coding.md). 문장형으로 끝난 줄: "${offendingLine.trim()}"`,
    );
  }
}

// 저장소 전체(웹·패키지·모바일 쉘)가 pnpm 하나를 씀(docs/decisions 참고). 다른 패키지 매니저 명령은 lockfile을 어긋나게 해 막음
if (toolName === 'Bash' && /(^|[\s;&|(])(npm|npx|yarn)\s/.test(content)) {
  deny(
    '이 프로젝트는 pnpm만 사용합니다. npm, npx, yarn 대신 pnpm을 사용하세요(`pnpm --filter <패키지> <스크립트>`, `pnpm exec`, `pnpm dlx`).',
  );
}

// ── git 위험 명령 ────────────────────────────────────────────────────────────
// 요청 범위 밖 변경의 커밋 혼입, 이력 덮어쓰기, 커밋·푸시 hook 우회 방지.
// 사람이 터미널에서 직접 실행하는 건 허용. 막힌 이유는 agent에게 전달하고 agent가 사용자 확인.
// 따옴표 안 문자열(커밋 메시지 등)과 heredoc 본문은 명령이 아니므로 걷어낸 뒤 명령 단위로 검사.
// ponytail: 정규식 기반이라 `sh -c "git ..."`처럼 따옴표로 감싼 명령은 검사 불가. 방어의 한 겹일 뿐.
function stripNonCommandText(command) {
  return command
    .replace(/<<-?\s*(['"]?)(\w+)\1[^\n]*\n[\s\S]*?\n[ \t]*\2(?=\n|$)/g, '')
    .replace(/'[^']*'/g, "''")
    .replace(/"(?:\\.|[^"\\])*"/g, '""');
}

function gitCommands(command) {
  const commands = [];

  for (const segment of stripNonCommandText(command).split(/&&|\|\||[;|\n]/)) {
    const words = segment.trim().split(/\s+/).filter(Boolean);

    while (words.length > 0 && /^[A-Za-z_][A-Za-z0-9_]*=/.test(words[0])) words.shift();
    if (words[0] !== 'git') continue;

    let index = 1;

    while (index < words.length && words[index].startsWith('-')) {
      index += ['-C', '-c', '--git-dir', '--work-tree'].includes(words[index]) ? 2 : 1;
    }

    if (index < words.length) commands.push({ sub: words[index], args: words.slice(index + 1) });
  }

  return commands;
}

// `-am`, `-fu`처럼 묶인 짧은 옵션 안의 문자 확인.
const hasShort = (args, letter) =>
  args.some((arg) => /^-[A-Za-z]+$/.test(arg) && arg.includes(letter));
const isMainRef = (arg) => /^\+?(?:[^:\s]+:)?(?:refs\/heads\/)?(?:main|master)$/.test(arg);

if (toolName === 'Bash') {
  const command = toolInput.command ?? '';

  if (/(^|\s)HUSKY=0(\s|$)/.test(stripNonCommandText(command))) {
    deny('HUSKY=0으로 git hook을 끄지 않습니다. hook이 실패하면 원인을 고치세요.');
  }

  // heredoc 본문까지 보려고 걷어내기 전 원문 검사.
  const writesMessage = /\bgit\s+(?:-\S+\s+)*commit\b|\bgh\s+pr\s+(?:create|edit)\b/.test(command);
  const aiAttribution =
    /co-authored-by:[^\n]*(?:claude|anthropic|copilot|codex|openai|chatgpt)|generated (?:with|by)[^\n]*(?:claude|codex|copilot|chatgpt)/i;

  if (writesMessage && aiAttribution.test(command)) {
    deny(
      '커밋 메시지와 PR 본문에 Co-Authored-By, Generated with 같은 AI 출처 문구를 넣지 않습니다(docs/conventions/commit.md).',
    );
  }

  for (const { sub, args } of gitCommands(command)) {
    const has = (...flags) => flags.some((flag) => args.includes(flag));

    if (
      (sub === 'commit' || sub === 'push') &&
      (has('--no-verify') || (sub === 'commit' && hasShort(args, 'n')))
    ) {
      deny('--no-verify로 husky hook을 건너뛰지 않습니다. hook이 실패하면 원인을 고치세요.');
    }

    if (sub === 'push') {
      const forced =
        has('--force') || hasShort(args, 'f') || args.some((arg) => /^\+[^+]/.test(arg));

      if (forced && !args.some((arg) => arg.startsWith('--force-with-lease'))) {
        deny(
          '강제 푸시는 --force-with-lease로만 합니다. --force는 그사이 다른 사람이 올린 커밋을 말없이 지웁니다.',
        );
      }

      if (args.filter((arg) => !arg.startsWith('-')).some(isMainRef)) {
        deny(
          'main·master에는 직접 push하지 않습니다. 작업 브랜치에서 PR을 여세요(docs/conventions/git.md).',
        );
      }
    }

    if (
      sub === 'add' &&
      (args.some((arg) => ['.', './', '*', ':/', '--all', '--update'].includes(arg)) ||
        hasShort(args, 'A') ||
        hasShort(args, 'u'))
    ) {
      deny(
        'git add는 폴더·전체 단위(., -A, -u)로 하지 않습니다. 내가 바꾼 파일 경로를 하나씩 적어 add하세요. 요청 범위 밖 변경이 섞이지 않게 합니다.',
      );
    }

    if (sub === 'commit' && (has('--all') || hasShort(args, 'a'))) {
      deny(
        'git commit -a는 금지입니다. 추적 중인 수정 파일이 전부 담겨 요청 범위 밖 변경이 섞입니다. 파일 경로를 적어 git add한 뒤 -a 없이 커밋하세요.',
      );
    }

    if (
      (sub === 'reset' && has('--hard')) ||
      (sub === 'clean' && (has('--force') || hasShort(args, 'f'))) ||
      ((sub === 'checkout' || sub === 'switch') &&
        (has('--force', '--discard-changes') || hasShort(args, 'f'))) ||
      (sub === 'checkout' && args.includes('.')) ||
      (sub === 'restore' && args.includes('.') && !has('--staged') && !hasShort(args, 'S'))
    ) {
      deny(
        '커밋 안 된 변경을 되돌릴 수 없게 지우는 명령입니다. 지울 파일 경로를 직접 지정하거나, 사용자에게 먼저 확인받은 뒤 사용자가 직접 실행하게 하세요.',
      );
    }

    if (sub === 'stash' && ['pop', 'drop', 'clear'].includes(args[0])) {
      deny(
        'git stash pop·drop·clear는 막습니다. stash는 다른 작업과 함께 쓰이므로 git stash list로 항목을 확인한 뒤 git stash apply로 적용하고, 정리는 사용자에게 확인받으세요.',
      );
    }

    if (
      sub === 'branch' &&
      (has('--delete') || hasShort(args, 'D')) &&
      (has('--force') || hasShort(args, 'D'))
    ) {
      deny('git branch -D는 병합되지 않은 커밋을 잃을 수 있습니다. 사용자에게 먼저 확인받으세요.');
    }
  }

  // 스킬을 거치지 않은 PR 생성의 리뷰 누락 방지. 위 차단 규칙 뒤라 차단이 우선
  // ponytail: `bash -c "gh pr create"`처럼 따옴표 안 명령은 못 잡음. 셸 주석 속 문구는 확인 창 한 번 더(무해)
  if (
    // GitHub Actions(AI 자동 작업)는 확인 창을 띄울 사람이 없어 ask가 곧 거부라 제외
    process.env.GITHUB_ACTIONS !== 'true' &&
    /(^|[\s;&|(])(\S*\/)?gh\s[^;&|\n]*\bpr\s[^;&|\n]*\bcreate\b/.test(stripNonCommandText(command))
  ) {
    console.log(
      JSON.stringify({
        hookSpecificOutput: {
          hookEventName: 'PreToolUse',
          permissionDecision: 'ask',
          permissionDecisionReason:
            'PR을 올리기 전에 bunch-reviewer 리뷰를 거쳤는지 확인하세요. 거치지 않았으면 prepare-pull-request로 올립니다(docs/agent/bootstrap.md 「필수 호출 기준」).',
        },
      }),
    );
  }
}
