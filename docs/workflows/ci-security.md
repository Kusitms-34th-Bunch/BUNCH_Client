# CI 보안

시크릿 스캔, 공급망 변조 가드, 리뷰 강제처럼 저장소를 지키는 자동 검사와 관리자 설정을 둔다. 보안 정적 분석의 머지 차단은 `docs/workflows/ci.md` 「필수 체크」, SonarQube Cloud 알림은 `docs/workflows/static-analysis.md`, 코드 변경의 보안 리뷰 기준은 `docs/workflows/security-review.md`를 본다.

## 시크릿 스캔

`security.yml`은 전체 이력(`fetch-depth: 0`)을 gitleaks로 스캔해서 커밋된 토큰·키·`.env` 값을 찾는다. 저장소를 공개로 돌린 뒤에도 그대로 둔다. `gitleaks-action`은 조직 저장소에서 라이선스 키가 필요해 쓰지 않고, 공식 이미지를 digest로 고정해 직접 실행한다. `--redact`라서 시크릿 값은 로그에 찍히지 않고, `--verbose`로 규칙·파일·줄·커밋·fingerprint가 나온다. 반복되는 오탐 유형(문서의 디자인 토큰 Tailwind 클래스)은 저장소 루트의 `.gitleaks.toml` 허용 목록으로 제외한다. 허용 목록은 기본 규칙을 유지한 채 해당 규칙·파일·값 형태가 모두 맞을 때만 뺀다. 한 번뿐인 오탐은 `.gitleaksignore`에 fingerprint를 이유와 함께 추가한다. fingerprint에는 커밋 해시가 들어가서 같은 줄을 다시 고치면 다시 걸린다. 시크릿이 실제로 노출됐다면 예외가 아니라 해당 키를 폐기하고 교체한다.

의존성 취약점은 workflow로 따로 스캔하지 않는다. 저장소를 공개로 돌리면 Dependabot alerts와 security updates를 무료로 쓸 수 있어(`.github/dependabot.yml`) 같은 취약점 DB를 중복해서 보게 된다.

Dependabot 버전 업데이트는 공개 14일이 지난 버전만 연다(`cooldown`). pnpm 11은 공개 1일이 안 된 버전을 설치하지 않아(`minimum-release-age` 기본값) 갓 나온 버전 PR은 CI 설치에서 실패하기 때문이다. 정확히 고정한 도구(`oxlint`·`oxlint-tsgolint`·`oxfmt`·`@playwright/test`)는 버전 업데이트에서 빼고 사람이 올린다. oxlint는 규칙 대조(결정 037), oxfmt는 포맷 결과, `@playwright/test`는 E2E 컨테이너 이미지 태그를 함께 바꿔야 하기 때문이다. `cooldown`은 버전 업데이트에만 적용되고 보안 업데이트(security updates)는 바로 열린다.

## 변조 가드와 CODEOWNERS

저장소가 탈취된 계정으로 변조되는 공급망 공격을 막기 위한 두 겹이다. 폴더를 열거나 `install`·`dev`·`lint`를 돌리는 것만으로 코드가 실행되게 만드는 변경이 대상이다.

- `turbo/workflows/check-suspicious.mjs`(`pnpm check:suspicious`)가 의존성 없이 아래를 검사한다. `ci.yml`에서는 `pnpm install` **전에** 먼저 실행하고, 로컬의 `pnpm verify`에도 포함된다. `node turbo/workflows/check-suspicious.mjs --self-test`로 규칙이 알려진 수법을 잡는지 확인할 수 있다.
  - `.vscode/tasks.json`의 `folderOpen` 자동 실행, `.vscode/settings.json`의 `task.allowAutomaticTasks` 켜기
  - 공백 80칸 이상 뒤에 이어지는 코드, 3000자가 넘는 JS·TS 한 줄, 난독화 도구의 `_0x…` 식별자
  - 폰트 확장자(`.eot`, `.woff`, `.ttf` 등)인데 바이너리가 아닌 파일
  - `package.json`의 설치 시점 스크립트(`preinstall`, `postinstall` 등, `prepare: "husky"`만 허용), `curl`·`wget`·`eval`, 허용 경로(`turbo/`, `.agents/`, `.github/`, `scripts/`) 밖 파일의 `node` 실행. 단 `node --test <이름>.test.mjs`처럼 테스트 파일을 실행하는 형태는 허용한다. 파일 내용은 검사하지 못하므로 악의적인 테스트 파일은 코드 오너 리뷰로 막는다.
  - `.gitignore`에서 `.env`가 빠지는 변경
  - `pnpm-workspace.yaml`(루트와 `apps/mobile-shell`)의 최상위 키는 허용 목록(`packages`·`catalog`·`packageExtensions`·`patchedDependencies`·`allowBuilds`)만 둔다. `pnpmfile`·`configDependencies`·`overrides` 등은 설치 때 저장소 코드를 실행하거나 받을 패키지를 바꿔치기하는데, 금지 키 목록은 YAML의 다른 문법(flow map·명시적 키 등)으로 피할 수 있어 허용 목록으로 본다. BOM이나 들여쓴 최상위 키로 시작하는 파일, 그 밖의 폴더에 있는 `pnpm-workspace.yaml`도 걸린다
  - `catalog`·`packageExtensions` 값은 버전 범위(`^1.2.3`·`~6.0.3`·`*`)와 `true`/`false`만 둔다. `npm:` 별칭·git·URL·`file:`·`link:`는 받는 패키지를 바꾸므로 막고, TS 7 별칭(`'@typescript/native': npm:typescript@…`, 결정 036)만 허용한다
  - 최상위 키 줄에는 값을 두지 않는다(flow map·앵커 금지). `allowBuilds` 아래는 `이름: true|false` 모양만 두고, 설치 스크립트를 켜는(`true`) 패키지는 허용 목록(`esbuild`·`@sentry/cli`)만 둔다. `True`·태그·다음 줄 값도 걸린다
  - `patchedDependencies`는 허용한 패키지(`@ssgoi/core`)만 `patches/` 바로 아래 `.patch` 파일로 고친다. 패치 파일도 코드 검사 대상이다
  - oxlint 설정(`.oxlintrc.json(c)`·`oxlint.config.*`)은 루트·web·admin·landing·design-system·api-core·bridge와 `packages/lint-config/oxlint/`에만 둔다. oxlint가 하위 폴더 설정도 읽어 `jsPlugins`·설정 코드를 lint 때 실행하기 때문이다(결정 037). `jsPlugins`는 허용 목록(자체 규칙 2개·TanStack 플러그인)만, `extends`는 `packages/lint-config/oxlint/*.json`만 가리킨다. `build`처럼 이름만으로 건너뛰는 폴더 안도 본다
  - `.pnpmfile.cjs`(설치 때 저장소 코드 실행), `.npmrc`(node 옵션·스크립트 셸·레지스트리 변경)는 어느 폴더든 걸린다
  - `.vscode` 안의 실행 스크립트(`.sh` 등)는 허용 목록(지금은 없음)만 두고, 허용된 것도 `curl`·`wget`·`eval`이 있으면 걸린다
  - 에이전트 설정(어느 폴더든 `.claude/settings.json`, `.codex/hooks.json`) 안의 모든 `command`(훅·statusLine)는 `.claude/hooks/*.mjs`를 `node`로 실행하는 형태만 허용한다. `apiKeyHelper`, 코드를 끼우거나 실행 파일을 바꿀 수 있는 `env`(`NODE_OPTIONS`·`PATH`·`NODE_PATH` 등), `command`가 아닌 형태의 훅, `.mcp.json` 서버를 승인 없이 켜는 `enableAllProjectMcpServers`·`enabledMcpjsonServers`도 걸린다. `settings.local.json`도 커밋할 수 있어 CI에서는 같은 규칙으로 보고, `.gitignore`는 어느 폴더의 것이든 무시한다(`**/.claude/settings.local.json`)
  - 커밋된 심볼릭 링크는 `.claude/skills/<이름>` → `.agents/skills/<이름>`만 허용한다(링크로 위 경로 기반 규칙을 피하지 못하게)
  - 규칙은 경로·형태만 보고 파일 내용의 의도는 판단하지 못한다. 허용 형태의 새 훅 스크립트, `patches/`, `.mcp.json`, `.codex/config.toml` 변경은 CODEOWNERS 승인으로 막는다
- 휴리스틱이라 우회될 수 있고 오탐도 있을 수 있다. 의도한 변경이 걸리면 코드 오너와 확인한 뒤 스크립트의 허용 목록을 조정한다. 방어의 기본은 아래 리뷰 강제와 계정 보안이다.
- `.github/CODEOWNERS`는 모든 파일을 `@KyeongJooni`, `@Hyochan02`, `@yewon20804`가 소유하게 해서 PR마다 리뷰어로 자동 요청한다(PR 작성자 본인은 요청되지 않고, 오너는 저장소에 write 권한이 있어야 인정된다). `.github/`, `.vscode/`, `.husky/`, `.claude/`, `.codex/`, `.mcp.json`, `.npmrc`, `.pnpmfile.cjs`, `turbo/`, `scripts/`, `.agents/scripts/`, `package.json`, `pnpm-workspace.yaml`, `.oxlintrc.json` 같은 실행 경로는 별도 줄로 두어, 전체 소유 범위가 바뀌어도 실행 경로의 오너 목록이 유지되게 한다. 파일마다 **마지막으로 맞는 줄이 적용**되므로, 전체 소유(`*`) 줄은 맨 위에 두어 아래 실행 경로 줄이 덮어쓰게 한다. `*`를 맨 아래로 옮기면 실행 경로 보호가 풀린다. 이 파일만으로는 승인이 강제되지 않으므로 저장소 관리자가 branch protection(ruleset)에서 **Require review from Code Owners**를 켜야 한다. 켜면 PR이 바꾼 파일마다 그 파일 오너 중 한 명(작성자 제외)의 승인을 받아야 머지된다.

### 리뷰 강제와 계정 보안

저장소 관리자가 GitHub에서 설정하면 이번 공격 유형을 더 막을 수 있다(이 저장소의 코드로는 강제되지 않으며, 설정 여부는 코드에서 확인할 수 없다).

- `main`·`develop` ruleset(`protection`): PR 필수, 머지 전 승인 1명 이상, force push·삭제 금지, Code Owners 승인 필수(2026-12-19 관리자 확인, 두 브랜치 모두). bypass는 조직 관리자다. 「Restrict updates」 규칙은 승인을 받아도 PR 머지까지 막으므로 두지 않는다
- 자동 PR용 쓰기 토큰 `OPENAPI_SYNC_PR_TOKEN`은 저장소 secret에 둔다(2026-12-19 관리자 확인). `openapi-drift.yml`의 `publish`가 지정한 `openapi-sync` environment에는 배포 브랜치 제한과 secret이 없어 실행 기록만 남는다. 그래서 다른 브랜치의 workflow도 이 토큰을 읽을 수 있고, 남는 위험은 아래 디자인 토큰과 같다. 브랜치로 격리하려면 environment의 배포 브랜치를 `develop`으로 제한하고 secret을 옮긴 뒤 저장소 secret을 지운다. 같은 이름의 저장소 secret이 남아 있으면 다른 브랜치에서 계속 읽히고, schedule 실행이 멈추지 않게 Required reviewers는 두지 않는다. 두 자동 PR 토큰 모두 이 저장소의 contents·pull-requests 쓰기만 가진 fine-grained 토큰에 만료일을 둔다
- `DESIGN_TOKENS_PR_TOKEN`도 저장소 secret에 둔다(2026-12-19 결정). `design-token`에는 write 권한자 누구나 push할 수 있어서, 그 브랜치로 제한한 environment에 둬도 workflow를 바꿔 push하면 읽힌다. `design-token` 전용 ruleset은 삭제·force push만 막고(bypass 조직 관리자) push하는 사람은 제한하지 않는다. PR 필수 규칙을 걸면 Tokens Studio와 workflow의 직접 push가 막히므로 `protection`에 넣지 않는다. 이 브랜치의 변경은 `develop` PR의 승인을 거쳐 들어간다. `publish`가 지정한 `design-tokens` environment는 없으면 첫 실행 때 제한 없이 자동으로 생긴다. 이 environment에는 보호 규칙과 같은 이름의 secret을 추가하지 않는다
- 남는 위험: write 권한자가 다른 브랜치의 workflow로 두 자동 PR 토큰 중 하나를 읽으면, 토큰 주인 계정으로 자기 PR을 승인해 승인 1명을 채울 수 있다. 토큰 주인이 CODEOWNERS에 있으면 Code Owners 승인도 채워져 `develop`·`main`까지 혼자 머지할 수 있다. `design-token` PR은 작성자가 토큰 주인이라, 브랜치에 push한 사람이 직접 승인할 수도 있다. 그래서 리뷰어는 이 PR의 diff가 `tokens.json`·`tokens.css`뿐인지 확인한다. write 권한을 좁게 관리하고, 유출이 의심되면 토큰을 폐기한다
- `OPENAPI_SYNC_PR_TOKEN`·`DESIGN_TOKENS_PR_TOKEN` 모두 `Workflows` 권한 없이 발급한다. 그러면 `.github/workflows`를 바꾸는 push가 거부돼, 토큰으로 workflow를 바꿔 다른 secret을 꺼내는 경로가 줄어든다. Tokens Studio가 쓰는 PAT도 같다
- `CHROMATIC_PROJECT_TOKEN`은 모든 브랜치 push에서 돌아야 해서 저장소 secret에 남는다. 공급망 코드는 job 경계로 막지만, write 권한자가 다른 브랜치에서 `chromatic.yml`을 바꾸면 읽을 수 있다(영향은 스냅샷 업로드·baseline 조작). 남는 위험으로 두고 write 권한을 좁게 관리한다
- 정적 분석(`static-analysis.yml`)은 secretless 분석이라 저장소에 토큰 secret이 없다. 다만 write 권한자는 아무 브랜치의 workflow에서 30분짜리 분석 토큰을 받을 수 있다. 영향은 SonarQube Cloud 쪽 분석 결과 위조(기준선 덮어쓰기 등)이고, 머지를 막는 체크가 아니라 머지 판정은 바뀌지 않는다. 남는 위험으로 두고 write 권한을 좁게 관리한다(`docs/workflows/static-analysis.md`)
- AI 자동 작업(`ai-fix.yml`)의 `CLAUDE_CODE_OAUTH_TOKEN`은 `ai-fix`, `DISCORD_BOT_TOKEN`은 `ai-fix-notify` environment(둘 다 배포 브랜치 `develop`)에만 둔다. `/install-github-app`이 저장소 secret으로 토큰을 등록하면 environment로 옮기고 저장소 secret은 지운다. 구독 토큰은 발급한 사람 계정의 사용량을 쓰므로, 그 사람이 팀을 떠나면 다시 발급한다. 실행은 `AI` 라벨을 붙인 write 권한자만 시작할 수 있다. 허용한 명령만으로도 테스트·설정 파일을 고쳐 저장소 코드를 실행할 수 있어서, 경계는 라벨 전 입력 확인과 쓰기 권한자 댓글만 전달하는 필터다. 하위 프로세스 env 정리(`CLAUDE_CODE_SUBPROCESS_ENV_SCRUB`)는 best-effort 심층 방어다. 코드가 실행되면 부모 프로세스 env나 프로젝트 hook을 거쳐 토큰을 읽을 수 있다. Claude가 도는 job의 workflow 토큰은 읽기만 둔다. 리뷰 게시용 쓰기 토큰은 Claude가 없는 `review-publish` job에만 둔다. 유출이 의심되면 구독 토큰을 폐기하고 다시 발급한다(`docs/workflows/ci.md` 「AI 자동 작업」)
- `DISCORD_BOT_TOKEN`은 Discord 제보 봇(별도 저장소 `TEAM-BUNCH/bunch-team-tools`, Render에서 실행)의 토큰이다. 저장소 코드를 실행하는 `fix` job과 runner를 나눈 `notify` job에만 둔다. 같은 job의 다른 step은 같은 runner라 env를 나눠도 격리되지 않는다. 토큰이 새면 봇이 보는 채널의 메시지 원문을 읽고 글을 쓸 수 있다. 그래서 다른 채널에서는 봇 역할의 채널 보기를 거부해 봇이 버그 채널만 보게 한다(`@everyone`이 볼 수 있는 채널은 봇도 본다). 유출이 의심되면 Developer Portal에서 토큰을 다시 발급해 Render 서비스(재배포)와 `ai-fix-notify` 두 곳을 바꾸고, 의심 시점 이후 봇이 남긴 메시지·리액션을 확인한다
- 배포용 `VERCEL_TOKEN`·`SENTRY_AUTH_TOKEN`은 `production` environment(배포 브랜치 `main`)에만 두고 저장소 secret에는 두지 않는다
- develop 미리보기(`*-preview-deploy.yml`)는 `preview` environment(배포 브랜치 `develop`)에 미리보기 전용 `VERCEL_TOKEN`을 따로 둔다. Vercel 토큰은 프로젝트 단위로 좁힐 수 없어, 이 토큰으로도 같은 팀의 운영 web·admin 프로젝트를 배포·전환할 수 있다. 운영 배포를 지키는 기준이 「main 머지」에서 「develop 머지 + workflow 변경」까지 넓어진다. 두 브랜치 모두 PR·승인 1명·`/.github/` Code Owners 승인을 요구해 남는 위험으로 두고, 토큰에 만료일을 둔다. 유출이 의심되면 이 토큰만 폐기한다(`docs/workflows/preview-deployment.md`)
- write 권한은 필요한 사람에게만 주고, 오래 쓰지 않은 권한은 회수. `ai-fix.yml`의 `AI_FIX_MEMBERS`는 쓰기 권한자 중 댓글을 Claude에 전달하고 알림 대상 이슈를 열 수 있게 지정한 사람이다. 그 사람의 권한을 회수하면 목록에서도 뺀다. 목록에서 빠진 사람이 Discord 제보 봇이 이슈를 만들 때 쓰는 GitHub PAT의 주인이면 PAT를 폐기하고 목록에 있는 사람 계정으로 다시 발급한다
- 조직의 2단계 인증 필수, secret scanning과 push protection 사용
- 처음 받은 저장소는 에디터로 열기 전에 터미널에서 `.vscode/tasks.json`부터 확인하고, VS Code의 Workspace Trust는 끄지 않는다

## 공개 저장소 전제

`codeql.yml`, `storybook-deploy.yml`, `static-analysis.yml`은 저장소가 공개일 때만 동작한다.

- CodeQL: 비공개 저장소의 code scanning에는 GitHub Advanced Security가 필요하다. 결과는 저장소 Security 탭의 Code scanning에 쌓인다.
- 정적 분석: SonarQube Cloud Free 플랜은 공개 저장소만 줄 수 제한 없이 분석한다. 비공개로 돌리면 5만 줄 제한에 걸려 분석이 멈춘다(`docs/workflows/static-analysis.md`).
- Storybook 배포: 저장소 Settings → Pages의 Source를 GitHub Actions로 지정해야 배포된다. 주소는 `https://<owner>.github.io/<repo>/`이다.
