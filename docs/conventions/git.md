# Git Workflow

이슈 생성부터 브랜치, PR, 라벨까지 이어지는 흐름은 `.github/workflows/`에서 자동화되어 있다. 이 문서는 그 자동화가 실제로 하는 일을 설명한다. workflow와 문서가 어긋나면 workflow 파일이 기준이다.

## 브랜치 전략

- 작업 브랜치는 `develop`에서 만들고 `develop`으로 PR한다. 스택 PR은 앞 작업 브랜치에서 만들고 그 브랜치로 PR한 뒤, 앞 PR이 머지되면 base를 `develop`으로 바꾼다.
- `main`은 프로덕션 전용이다. `develop`에서 `main`으로 올리는 릴리스 PR로만 바뀌고, 직접 커밋하거나 push하지 않는다.
- 저장소의 default branch를 `develop`으로 설정한다. 이슈 브랜치 자동 생성(`create-work-branch.yml`)이 default branch에서 브랜치를 만들기 때문이다. default가 `main`이면 작업 브랜치가 프로덕션 코드에서 갈라진다.
- 이유는 `docs/decisions/records/005-branch-strategy.md`를 확인한다.

## 이슈 생성 → 브랜치 자동 생성

1. `.github/ISSUE_TEMPLATE/issue.yml`의 "📝 작업 이슈" 폼으로 이슈를 만든다. "작업 타입"은 설명이 붙은 선택지에서 고르고, "브랜치 이름"은 영문 소문자·숫자·하이픈으로 입력한다. "📌 작업 설명"과 "🛠️ 작업 목록"은 필수이며 "기준 브랜치 (선택)"과 "✅ 참고 자료 (선택)"은 선택이다. 기존 10개 타입은 유지한다.
2. 이슈가 열리면 `create-work-branch.yml`이 실행되어:
   - `.github/scripts/parse_issue.py`로 폼 값을 파싱하고
   - `<이슈번호>-<타입>/<브랜치명>` 형식의 브랜치를 기준 브랜치의 최신 커밋에서 만들어 push하고 (예: `12-feat/login-page`)
     - 기준 브랜치는 기본이 default branch이고, 폼의 "기준 브랜치 (선택)"에 원격 작업 브랜치 이름을 넣으면 그 브랜치다(스택 PR).
     - 스크립트는 늘 default branch의 것을 실행한다. 기준 브랜치는 만들 원본으로만 쓴다.
     - 기준 브랜치가 원격에 없으면 브랜치·라벨·담당자를 만들지 않고 댓글을 남긴 뒤 실패 처리한다.
     - 기준 브랜치가 `.github/workflows/`를 바꿨으면 `GITHUB_TOKEN`으로는 브랜치를 만들지 못할 수 있다. 만들지 못하면 직접 만드는 명령을 댓글로 남긴다.
   - 기본 제목의 `[작업]` 접두사를 제거한 뒤 이슈 제목을 `[Type] #번호 - 제목` 형식으로 바꾸고
   - 타입에 맞는 라벨(`FEAT`, `FIX` 등)을 만들고 이슈 라벨을 그 라벨로 바꾸고(열 때 붙어 있던 `AI`는 남김)
   - 작성자를 assignee로 지정하고
   - 같은 이름의 브랜치가 이미 있으면 새로 만들지 않고, 만들었는지 이미 있었는지를 댓글에 구분해 적는다.
   - 브랜치명, 기준 브랜치, 브랜치로 옮기는 명령(`git fetch origin`, `git switch <브랜치>`)을 이슈 댓글로 남긴다. 기준 브랜치가 default branch가 아니면 PR base를 그 브랜치로 두고, 기준 PR이 먼저 머지되면 base를 default branch로 바꾸라고 함께 안내한다. PR base는 자동으로 바꾸지 않는다.
3. 제목이 `[작업]`만 있거나 브랜치 이름이 비어 있거나 타입을 못 찾거나, 기준 브랜치가 브랜치 이름에 쓸 수 없는 값이거나 `main`이면 브랜치·라벨·담당자를 만들지 않고, 제목과 필수 폼 값을 확인하라는 댓글을 남긴 뒤 workflow를 실패 처리한다. 이 workflow는 이슈를 열 때만 실행되므로 내용을 고쳐도 다시 실행되지 않는다. 이슈를 닫고 새로 만든다.

PR을 열 때 이 이슈 제목이 PR 제목(`[Type] 제목`)이 되므로, 이슈 제목은 짧은 자연어 한 줄로 쓴다. 폼의 `[작업]`은 자동 정규화되며 CLI에서는 접두사 없이 쓴다. 함수·컴포넌트 이름 같은 구현 용어와 장문 서술은 피한다. 이전 폼의 "🌳 브랜치명 (Branch)"·"📂 브랜치 타입"과 단순 타입 값도 계속 인식한다. 새 폼의 설명형 타입은 이슈 파싱에서만 변환하며 PR 타입 판정 규칙은 유지한다.

폼·파서 변경 시 `python3 -m unittest discover -s .github/scripts -p 'test_*.py'`로 새 선택지, 이전 폼, 제목·브랜치·라벨과 PR 호환성을 확인한다.

## 작업 시작과 병렬 세션

- 구현 시작 시 `docs/workflows/development.md`의 "worktree를 만드는 기준"으로 작업 위치를 선택한다. 단일 작업은 feature 브랜치·현재 세션이 기본이다. 브랜치를 옮기기 전에 `git status --short`로 변경의 소유 작업을 확인한다. 다른 작업의 변경이나 실행 중 세션이 있으면 그대로 보존하고 새 작업만 worktree로 격리한다. 같은 작업의 변경은 충돌 없이 따라가는 경우에만 브랜치를 이동하며, 자동 stash·commit·reset으로 이동을 강제하지 않는다.
- 자동 생성된 브랜치로는 `git fetch origin && git switch <브랜치>`로 옮긴다. 직접 만들 때는 로컬 기준 브랜치를 거치지 않고 `git switch -c <이름> origin/<기준 브랜치>`로 만든다. 다른 사람이 머지하면 `origin/*`만 움직이고 로컬 브랜치는 멈춰 있어서, 로컬에서 파면 뒤처진 자리에서 시작한다.
- 아래에서 `<기준>`은 `origin/develop`이고, 스택 브랜치면 `origin/<기준 브랜치>`다.
- `git fetch origin` 후 대상 작업 폴더에서 `git rev-list --count HEAD..<기준>`으로 뒤처짐을 확인한다. 이슈 자동화는 기준 브랜치를 받은 시점의 커밋에서 브랜치를 만들며, 생성 후 들어온 변경은 자동 반영하지 않는다. 미커밋 변경이 없고 작업 커밋도 없는 신규 브랜치는 `git merge --ff-only <기준>`으로 최신화한다. 진행 중인 브랜치는 미커밋 변경을 보존하고 `develop` 반영 범위·충돌을 먼저 확인하며, 통합 커밋은 기존 커밋 승인 기준을 따른다. push된 브랜치를 자동 rebase·강제 push하지 않는다.
- 기존 PR 브랜치에 커밋을 더 올리기 전에 `gh pr view <번호> --json state`가 `MERGED`가 아닌지 확인한다. 머지된 뒤에 올린 커밋은 어디에도 반영되지 않으므로 새 이슈·브랜치·PR로 옮긴다.

### 격리·동시 구현용 worktree

생성 여부와 세션 수는 `docs/workflows/development.md`의 "worktree를 만드는 기준"을 따른다. 아래는 격리 또는 동시 구현으로 결정한 경우의 준비 절차이며, 새 이슈마다 worktree를 만들지는 않는다.

1. `git worktree list`와 현재 폴더의 `git status --short`를 확인한다. 해당 작업의 worktree가 있으면 재사용하되 다른 세션이 사용 중이면 넘겨받지 않는다. 현재 폴더의 미커밋 변경은 그대로 두고, 병렬 작업을 위해 그 폴더의 브랜치를 바꾸지 않는다.
2. `git fetch origin` 후 저장소 루트에서 아래 중 맞는 명령을 사용한다. 이슈 자동화가 만든 브랜치를 우선 사용하고 이슈 번호를 임의로 만들지 않는다. 자동화 실행 중이면 완료를 확인한 뒤 다시 fetch한다. 실패했으면 원인을 확인하며 대체 브랜치를 임의 생성하지 않는다. 직접 생성은 자동 생성 대상이 아니거나 수동 생성을 명시한 작업에만 사용한다. 이미 다른 worktree에서 사용하는 브랜치는 `--force`로 중복 연결하지 않는다.

   | 브랜치 상태      | 명령                                                                         |
   | ---------------- | ---------------------------------------------------------------------------- |
   | 로컬에 있음      | `git worktree add .worktrees/<작업명> <브랜치>`                              |
   | 원격에만 있음    | `git worktree add --track -b <브랜치> .worktrees/<작업명> origin/<브랜치>`   |
   | 새로 만들어야 함 | `git worktree add --no-track -b <브랜치> .worktrees/<작업명> origin/develop` |

   `--no-track`은 새 브랜치가 `origin/develop`을 upstream으로 추적하지 않게 한다. 처음 push할 때 `git push -u origin <브랜치>`로 같은 이름의 upstream을 만든다.

3. `.worktrees/`는 `.gitignore` 규칙(oxfmt·oxlint 포함)과 변조 가드(`check-suspicious`) 설정에서 제외된다. 각 worktree는 자기 폴더에서 검증한다. 새 worktree 안에서 `pnpm install --frozen-lockfile`을 실행한다. `node_modules`는 추적되지 않으므로 원래 폴더의 설치 상태를 그대로 사용할 수 없다. 환경 설정은 기존 예제를 따르고 비밀 값은 자동 복사하지 않는다. 개발 서버 포트를 분리하고 브라우저·검증 명령이 해당 worktree의 서버를 가리키는지 확인한다.
4. 다른 작업의 미커밋 변경은 새 worktree에 포함되지 않는다. 선행 구현이 필요하면 승인된 커밋이 준비된 뒤 반영하고, 반영한 기준 커밋을 인계에 남긴다. 공통 파일 변경과 통합 검증은 담당 세션이 수행한다.
5. 종료한 세션의 worktree는 변경이 없고 로컬 메모·환경 파일·검증 자료도 보관됐는지 확인한 뒤 `git worktree remove .worktrees/<작업명>`으로 정리한다. 강제 삭제와 브랜치 자동 삭제는 하지 않는다.

## PR 생성 시 자동 라벨·assignee와 타입 검사

`pr-metadata.yml`이 PR이 열리거나 재오픈·ready for review·제목 수정·동기화될 때 실행되어:

checkout에는 `contents: read`, 라벨·assignee·본문 수정에는 `issues: write`와 `pull-requests: write`를 사용한다. `permissions`에서 생략한 권한은 `none`이므로 checkout 읽기 권한도 명시한다.

- `develop` → `main` PR을 **열 때 한 번**, 본문이 비어 있거나 기본 PR 템플릿 그대로면 릴리스 본문으로 바꾼다. 본문은 "작업 내용: develop 변경사항을 main에 반영", "확인 사항: 개별 변경사항은 develop 머지 전 각 PR에서 확인"으로 구성한다. 직접 작성한 본문과 이후 수정한 내용은 보존한다. agent가 이 릴리스 PR 초안을 준비할 때도 같은 본문을 사용한다.
- PR을 **열 때 한 번**, 브랜치가 `<이슈번호>-<type>/<이름>` 형식이면 연결된 이슈의 제목으로 PR 제목을 `[Type] 제목`(예: `[Feat] 로그인 페이지`)으로 바꾼다. 이후에 고친 제목은 덮어쓰지 않으며, 이슈를 못 찾거나 브랜치가 형식에 안 맞으면 제목을 그대로 둔다.
- PR 제목(`[Type] 제목` 또는 `type: subject` 형식) 또는 브랜치명에서 타입을 다시 파싱해 같은 라벨을 붙인다(이미 있으면 그대로 둔다). 직접 추가한 라벨은 지우지 않으며, 제목이나 브랜치 타입을 바꿔도 이전 타입 라벨은 자동으로 지워지지 않으므로 필요하면 직접 지운다.
- PR을 **열 때 한 번**, 작성자가 `claude[bot]`이고 브랜치가 `<이슈번호>-<타입>/ai-…`이면 `AI` 라벨도 붙인다. 나중에 직접 지운 라벨은 다시 붙이지 않는다. 자세한 내용은 `docs/workflows/ci.md` 「AI 자동 작업」을 확인한다.
- PR에 assignee가 없으면 작성자를 지정한다(봇 PR 제외).
- `develop` → `main` 릴리스 PR은 타입 제목 검사와 타입 라벨 처리를 생략한다. `develop to main` 같은 제목을 그대로 쓸 수 있고, 릴리스 본문·assignee 처리는 유지한다. 그 외 PR은 제목과 브랜치명 어디에서도 타입을 찾지 못하면 `PR Metadata / Metadata` check가 **실패**한다. 필수 체크로 지정돼 있으면 머지할 수 없고, PR 제목을 `[Type] 제목` 또는 `type: subject` 형식으로 고치면 다시 실행되어 통과한다.
- fork에서 온 PR과 dependabot PR은 건드리지 않는다. 그 밖의 봇 PR은 제목 동기화와 타입 라벨은 적용하되, 타입을 찾지 못해도 check를 실패시키지 않는다.

## 디자인 토큰 자동 PR

- `.github/workflows/sync-design-tokens.yml`은 `design-token`의 `packages/design-system/tokens/tokens.json` 변경 또는 수동 실행을 대상으로 한다.
- pnpm·Node 24로 CSS 생성과 토큰 테스트를 실행하고 `tokens.css`만 같은 브랜치에 커밋·push한다. Git hook은 유지한다. 원본·CSS가 `develop`과 같으면 PR을 만들지 않고, 열린 `design-token` → `develop` PR이 있으면 재사용한다.
- 저장소 secret `DESIGN_TOKENS_PR_TOKEN`에 이 저장소만 선택한 fine-grained PAT를 등록한다. environment secret으로 옮기지 않는 이유는 `docs/workflows/ci-security.md` 「리뷰 강제와 계정 보안」을 확인한다. `Contents: Read and write`, `Pull requests: Read and write`만 주고 `Workflows` 권한은 주지 않으며 조직 정책에 따라 승인이 필요할 수 있다. Tokens Studio 연결용 PAT와 별도 관리하는 편이 만료·권한 관리에 편하다.
- PAT로 commit push와 PR 생성 요청을 인증해 후속 CI를 실행한다. [GitHub 공식 문서](https://docs.github.com/en/actions/concepts/security/github_token#when-github_token-triggers-workflow-runs)에 따르면 `GITHUB_TOKEN`으로 생성·갱신한 PR의 workflow는 승인 대기가 필요할 수 있다.
- 최초 적용 시 workflow·변환 스크립트와 최신 `develop` 변경을 `design-token`에도 반영해야 한다. 다음 디자인 변경 전에는 `develop`을 반영한다. `design-token` 전용 ruleset이 삭제를 막아 머지 후 브랜치 자동 삭제에서도 남는다. 브랜치가 없으면 Tokens Studio가 `No commit found for the ref design-token`으로 실패하므로 `git push origin origin/develop:refs/heads/design-token`으로 다시 만든다. 자동 merge·강제 push는 하지 않는다.

## OpenAPI 타입 자동 PR

- `.github/workflows/openapi-drift.yml`은 매일 09:00(KST)과 수동 실행 때 `develop`에서 생성 타입을 다시 만들고, 커밋본과 다르면 `openapi-sync` → `develop` PR(`[Chore] OpenAPI 생성 타입 갱신`)을 연다. 생성 파일만 바꾸고, 깨지는 코드는 그 PR의 CI(typecheck·test)로 드러난다.
- 바뀐 계약 때문에 깨지는 코드는 `openapi-sync`에 직접 커밋해 고친다. `develop`이 여전히 스펙과 다르면 다음 실행은 열린 PR의 브랜치 위에 새 생성 결과만 커밋하고 사람이 올린 커밋을 지우지 않는다. 기능 작업에서 직접 생성한 결과가 먼저 머지돼 `develop`이 최신이 되면 열린 PR은 그대로 남으므로(머지하면 충돌) 닫는다. 열린 PR이 없을 때만 `develop`에서 브랜치를 새로 만들어 강제 push하고, 덮어쓴 이전 커밋은 실행 로그에 남긴다. 포크에서 같은 이름 브랜치로 연 PR은 무시한다. PAT는 설치·생성을 하지 않는 별도 job(`publish`)에서만 쓴다. environment에 브랜치 제한이 없어 다른 브랜치에서도 수동 실행된다. 생성·PR은 `develop` 기준이지만 실행되는 workflow 정의는 그 브랜치의 것이다(남는 위험은 `docs/workflows/ci-security.md`). 수동 실행은 `develop`에서 한다.
- `develop`에서 repo secret `OPENAPI_SCHEMA_URL`(raw schema 주소)로 `pnpm gen:api-types`를 돌려 커밋된 `packages/api-core/src/generated/openapi.ts`와 비교한다. 인증 없이 열리는 개발 서버의 `/v3/api-docs`로 설정한다(운영 스펙은 2026-11-26 확인 기준 401). 그래서 생성 타입은 운영보다 앞선 개발 서버 계약을 따른다. secret이 없거나, HTML 주소이거나, 2xx가 아니면(상태 코드만 남김, 401·403은 인증이 필요한 주소) 설치 전에 실패한다. 공개 로그에 주소가 남지 않도록 요청 오류 메시지는 출력하지 않는다.
- job은 둘이다. `drift`(토큰 없음)가 설치·생성·비교를 하고, 다르면 Summary에 경로·operation 변경을 남기고 diff를 artifact로 올린 뒤 새 생성 파일과 요약만 넘긴다. `publish`(아래 PAT 사용, 설치·저장소 스크립트 없음)는 받은 파일을 확인한 뒤 PR을 연다(`sync-design-tokens.yml`과 같은 job 경계). PR 필수 체크가 아니다.
- 저장소 secret `OPENAPI_SYNC_PR_TOKEN`에 이 저장소만 선택한 fine-grained PAT(`Contents`·`Pull requests` Read and write, `Workflows` 없음)를 등록하고, 디자인 토큰 PAT와 따로 둔다. 남는 위험은 `docs/workflows/ci-security.md` 「리뷰 강제와 계정 보안」을 확인한다. 없으면 PR 없이 드리프트를 실패로만 알린다.
- PR을 merge할 때 `openapi-sync` 브랜치는 지워도 된다. 다음 드리프트 때 다시 만든다.

## Git hook (husky)

사람과 agent 모두 걸린다. `pnpm install`의 `prepare`가 hook을 건다.

- `pre-commit`: staged 파일에 `lint-staged`(oxlint·Tailwind 표준 클래스 자동 수정·oxfmt)를 실행한다.
- `commit-msg`: `commitlint`로 커밋 메시지 형식과 AI 출처 문구 금지를 검사한다. hook을 건너뛴 커밋은 PR CI(`Lint & Typecheck`의 커밋 메시지 단계)가 다시 검사한다. GitHub 웹에서 커밋할 때(리뷰 제안 일괄 반영의 기본 메시지 `Apply suggestions from code review` 등)도 메시지를 `type: subject`로 고친다.
- `pre-push`: `pnpm typecheck`만 실행한다(turbo 캐시가 있으면 몇 초, 없으면 10초 안팎). 테스트는 PR CI가 바뀐 파일과 관련된 것만(`--changed`) 실행한다. 공용 모듈을 바꾸면 로컬에서도 관련 테스트가 수백 개라 push를 수십 초씩 막았기 때문이다(2026-11-16, #410). push 전에 확인하려면 `pnpm --filter @app/web exec vitest run --changed origin/develop`처럼 직접 실행한다. 빌드는 오래 걸릴 수 있어 넣지 않았다.

실패하면 원인을 고치고 다시 시도한다. 최종 관문은 CI다.

## agent의 git 명령 제한

`prepare-commit`, `prepare-pull-request`, `prepare-issue`의 기본 결과는 검토할 내용과 복사해서 실행할 명령이다. 내용을 준비하기 전에 실행 승인을 요구하지 않는다.

- 커밋: 계획과 명령을 보여 준 뒤 실행 여부를 묻는다. 로컬 작업이므로 `gh` 인증은 필요 없다.
- PR·이슈: 초안과 명령을 보여 주고 `gh auth status`를 확인한다. 인증이 성공하면 실행 여부를 묻고, 실패하면 초안과 명령만 남긴다. 인증을 대신 시도하지 않는다.
- PR 리뷰 코멘트(`review-pr`): 스킬을 호출하면 dry-run을 보여 준 뒤 게시까지 한다. `--dry-run` 인자를 주면 게시하지 않는다. 게시는 `gh` 인증이 아니라 `GH_TOKEN`으로 동작한다.
- 사용자가 "명령만"·"초안만"을 요청하면 실행 여부를 묻지 않는다.

제시한 계획의 실행 질문에 "응"·"맞아"·"진행해"처럼 긍정하면 그 범위만 실행한다. 규칙이나 설명에 동의한 답변은 실행 승인으로 보지 않는다. 이미 같은 계획의 실행을 승인했다면 다시 묻지 않고, 계획이 바뀌면 새 범위를 보여 주고 승인을 받는다. 커밋 승인은 push·PR 승인을 대신하지 않는다. push·PR·이슈 생성에는 `gh auth status` 성공과 해당 작업의 승인이 모두 필요하다.

`.claude/hooks/guard-rules.mjs`가 agent가 실행하는 git 명령 중 위험한 것을 막는다(Claude Code·Codex 공통, 사람이 터미널에서 직접 실행하는 건 막지 않는다). 막힌 이유는 agent에게 전달된다.

- 강제 푸시는 `--force-with-lease`로만 하고, `main`·`master`에는 직접 push하지 않는다.
- `--no-verify`, `HUSKY=0`으로 husky hook을 건너뛰지 않는다.
- `git add .`·`-A`·`-u`, `git commit -a`는 쓰지 않는다. 파일 경로를 하나씩 적어 add한다.
- `reset --hard`, `clean -f`, `checkout .`, `restore .`, `stash pop·drop·clear`, `branch -D`처럼 되돌릴 수 없게 지우는 명령은 사용자 확인 뒤 사용자가 직접 실행한다.
- `gh pr create`는 막지 않고 실행 전에 사용자 확인을 요청한다(Claude Code 기준, Codex 동작은 미확인). 스킬을 거치지 않고 PR을 올려 리뷰가 빠지는 일을 막기 위해서다. 리뷰를 거치지 않았으면 `prepare-pull-request`로 올린다.

## 브랜치 타입

| 타입       | 라벨     | 용도                      |
| ---------- | -------- | ------------------------- |
| `feat`     | FEAT     | 새로운 기능 구현          |
| `fix`      | FIX      | 버그 수정                 |
| `hotfix`   | HOTFIX   | 긴급 수정                 |
| `refactor` | REFACTOR | 코드 리팩토링             |
| `remove`   | REMOVE   | 파일 삭제                 |
| `rename`   | RENAME   | 파일, 폴더명 수정 OR 이동 |
| `style`    | STYLE    | 스타일 작업               |
| `test`     | TEST     | 테스트                    |
| `docs`     | DOCS     | 문서 수정                 |
| `chore`    | CHORE    | 기타 작업                 |

이 표와 실제 라벨 색상·설명은 `.github/scripts/parse_issue.py`의 `LABEL_MAP`이 기준이다. 타입을 추가·변경하면 이슈 템플릿의 드롭다운과 함께 갱신한다.

## PR 제목과 커밋 메시지

PR 제목은 `[Type] 제목`(자동 설정), 커밋 메시지는 `type: subject`다(scope는 한 영역에 한정된 변경에만 `type(scope): subject`로 쓴다). 둘의 type은 위 브랜치 타입과 같은 값을 쓴다(`commitlint`의 `type-enum`도 같은 값만 허용하고, Tokens Studio 토큰 원본 커밋용 `design`만 더 허용한다). 커밋 메시지 형식 자체는 `docs/conventions/commit.md`를 따른다.

## 알림

`create-work-branch.yml`은 이슈 제목·라벨·담당자 지정과 브랜치 생성·안내가 성공한 뒤 이슈 생성 알림을 보낸다. 제목과 담당자는 GitHub의 이슈 수정 응답을 사용하고 링크·작성자를 함께 표시한다. 잘못된 폼이나 자동화 실패 시 알림을 보내지 않는다. 이슈 본문은 보내지 않고 Discord 멘션은 비활성화한다.

PR 열림·재오픈·ready for review 알림은 `pr-metadata.yml`의 notify job이 metadata 처리(제목 동기화·라벨) 뒤에 보내며, 이벤트 값이 아니라 현재 PR 제목을 읽는다. PR merge 알림은 `discord-notify.yml`이 보낸다. PR merge는 배포 완료를 뜻하지 않는다. 두 workflow 모두 Discord webhook(`secrets.DISCORD_WEBHOOK_URL`)을 사용하며, webhook이 설정되지 않으면 전송을 건너뛴다.
