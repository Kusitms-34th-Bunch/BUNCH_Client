# 디자인 시스템 CI

디자인 시스템 Storybook의 시각 검토·배포와 디자인 토큰 동기화 workflow를 둔다. 앱 화면의 시각 비교(`visual.yml`)는 `docs/workflows/e2e-testing.md` 「시각 비교」를 본다.

## Storybook 시각 검토

- job은 셋이다. `build`(토큰 없음)가 변조 가드·설치·`build-storybook --stats-json`을 하고 정적 빌드를 artifact(1일 보관)로 넘긴다. `publish`(Chromatic 토큰 있음)는 설치·빌드 없이 checkout(TurboSnap용 git 기록)과 받은 정적 빌드만으로 올린다. 의존성 install script·Storybook 빌드 플러그인이 토큰에 닿지 못하게 job 경계로 나눈 것이다. `a11y`(토큰 없음, Playwright 이미지)는 받은 정적 빌드로 스토리마다 axe 접근성 검사(`pnpm e2e:storybook-a11y`, `testing.md`)를 돌린다.
- 모든 브랜치의 `push`(태그 제외) 중 design-system·`e2e/storybook`·Playwright 설정·`package.json`·`pnpm-lock.yaml`·`pnpm-workspace.yaml`·workflow 자신의 변경에서 돈다. `CHROMATIC_PROJECT_TOKEN`이 없으면(Dependabot, 토큰 미등록) `publish`의 단계를 건너뛰어 성공으로 끝난다. 포크 PR은 이 저장소에 push가 없어 실행되지 않는다.
- `chromatic.yml`은 Storybook을 이 저장소의 `build` job에서 빌드하고, `publish` job이 그 결과만(`storybookBuildDir`) Chromatic에 올린다. `pull_request` 이벤트는 임시 병합 커밋 때문에 baseline이 잘못 잡힐 수 있어 Chromatic 문서대로 `push`만 쓴다. 변경이 감지돼도 기본 종료 코드는 0이라 체크가 실패하지 않으며, merge commit만 허용하므로 `autoAcceptChanges`는 쓰지 않는다(squash·rebase 병합을 쓰게 되면 다시 검토). `push`와 paths 필터로 동작하므로 변경이 paths 밖이면 그 커밋에는 실행이 없다. 따라서 Chromatic을 필수 체크로 지정하면 해당 PR이 대기 상태로 남아 쓸 수 없다. 브랜치 push마다 실행되지만 TurboSnap이 동작하면 바뀐 story만 찍는다. 동작하지 않을 때는 PR을 열기 전 WIP push도 스냅샷 한도를 쓴다. 프로젝트 토큰은 Chromatic에서 만들어 저장소 Secrets에 `CHROMATIC_PROJECT_TOKEN`으로 등록하며, 채팅·문서·로그에 쓰지 않는다.
- 변경된 story만 찍는 `onlyChanged`(TurboSnap)를 켜 두었다. 이를 위해 `build-storybook --stats-json`으로 `preview-stats.json`을 만들고(미리 빌드한 Storybook을 쓸 때 필요), 모노레포라서 `storybookBaseDir`·`storybookConfigDir`를 repo root 기준으로 지정한다. `tokens/*.css`는 `storybook.css`가 `@import`해서 의존 그래프에 별도 모듈로 잡히지 않으므로 `externals`로 지정해 바뀌면 전체를 다시 찍는다. 문서로 확인한 사항(Chromatic TurboSnap 문서): Storybook 8+의 Vite는 `--stats-json`을 지원하고, stats 파일이 없으면 빌드를 실패시키지 않고 전체를 찍는다. TurboSnap은 `pull_request` 트리거와 호환되지 않아 `push`만 쓴다. `package.json`·`pnpm-lock.yaml`·`.storybook`·`preview`가 import하는 파일·`externals`가 바뀌면 전체를 다시 찍는다. merge commit은 조상이 둘이라 예상보다 많이 다시 찍을 수 있다. 확인하지 못한 사항: `storybookConfigDir`·`externals`의 기준 경로와 여러 줄 값의 분리는 문서 예시를 따랐을 뿐 실행으로 확인하지 않았고, 문서에 Yarn PnP 설명이 없고(로컬 빌드에서 stats 생성과 모듈 경로 `./src/...`만 확인), 사전 조건에 "완료된 CI 빌드 10개"가 있어 처음에는 전체가 찍힐 수 있으며, 실제 Chromatic 실행으로 바뀐 story만 선택되는지 확인하지 않았다. 매번 전부 찍히거나 필요한 story를 놓치면 이 설정을 다시 검토한다.
- 무료 플랜에는 월 스냅샷 한도가 있다. 시각 검토가 필요 없는 story는 `parameters: { chromatic: { disableSnapshot: true } }`로 제외하고, 변형 조합은 한 story(예: Button `Matrix`)에 모아 스냅샷 수를 줄인다. Toast처럼 `Matrix`가 모든 형태를 보여 주면 개별 story는 스냅샷에서 제외한다. 한도 초과 시 동작은 Chromatic 문서를 확인한다.
- 앱 화면 단위 시각 검증은 Playwright 스냅샷이 맡고, 화면이 생긴 뒤 별도로 도입한다.

## Storybook 배포

`storybook-deploy.yml`은 develop push(design-system·`package.json`·`pnpm-lock.yaml`·`pnpm-workspace.yaml`·workflow 자신의 변경)와 수동 실행에서 디자인 시스템 Storybook을 빌드해 GitHub Pages에 배포한다.

- 설치 전에 변조 가드를 실행한다.
- 빌드(artifact 업로드)와 배포를 다른 job으로 나눈다. 한 job이면 배포가 방금 올린 artifact를 찾지 못하는 경우가 있다.
- Pages 쓰기 권한(`pages`·`id-token`)은 저장소 코드를 실행하지 않는 배포 job에만 준다.
- 공개 저장소와 Pages Source 설정이 전제다(`docs/workflows/ci-security.md` 「공개 저장소 전제」).

## 디자인 토큰 동기화

`sync-design-tokens.yml`은 `design-token`에 Push된 `packages/design-system/tokens/tokens.json` 변경 또는 수동 실행을 대상으로 한다. job은 둘이다. 비밀이 없는 `build`가 의존성을 설치하고 `pnpm tokens:build`, `pnpm tokens:check`, 토큰 변환 테스트를 실행한 뒤 `tokens.css` 한 파일만 artifact로 넘긴다. `publish`만 `design-tokens` environment의 `DESIGN_TOKENS_PR_TOKEN`을 쓰며, 설치와 저장소 스크립트를 실행하지 않는다. `build`가 검사한 커밋을 checkout하고 받은 파일이 일반 파일 하나이고 크기가 정상인지 확인한 뒤 커밋하고, `develop` PR을 생성하거나 갱신한다. 의존성 install script 같은 공급망 코드가 git 설정이나 `$GITHUB_ENV`로 토큰에 닿는 경로를 job 경계로 막기 위해서다(git 옵션을 덧붙이는 방식으로는 같은 runner의 변조를 막지 못함). 두 job 사이에 `design-token`이 움직였으면 push가 fast-forward로 실패한다. 그 push가 `tokens.json`을 바꿨으면 다음 실행이 처리하고, 아니면(예: `develop` 반영) 수동으로 다시 실행한다. 받을 자리의 `tokens.css`가 링크면 덮어쓰지 않고 멈춘다.

environment `design-tokens`의 secret `DESIGN_TOKENS_PR_TOKEN`에는 Contents와 Pull requests의 읽기·쓰기 권한만 필요하다(`Workflows` 권한은 주지 않음). `design-token`에도 workflow, 변환 스크립트와 package 명령을 함께 유지한다. 최초 파일 반영 직후에는 workflow를 한 번 수동 실행하고, 이후 토큰 원본 Push부터 자동 실행한다.
