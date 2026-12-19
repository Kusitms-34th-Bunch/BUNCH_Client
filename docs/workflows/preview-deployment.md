# 미리보기 배포(develop)

디자이너처럼 GitHub에 들어오지 않는 팀원이 develop 기준 화면을 보는 고정 주소다. 앱마다 주소가 하나씩 있고, develop에 push가 들어올 때마다 최신 커밋으로 덮어쓴다. 피드백 위젯은 이 미리보기에만 붙인다([어드민 화면 피드백 위젯](./admin-feedback.md)).

| 앱     | 주소                                 | workflow                   | 앱별 세부                                         |
| ------ | ------------------------------------ | -------------------------- | ------------------------------------------------- |
| 어드민 | `https://bunch-admin-dev.vercel.app` | `admin-preview-deploy.yml` | [어드민 배포](./admin-deployment.md) 「미리보기」 |

## 공통 규칙

- **기준 브랜치**: develop에 있던 커밋만 배포한다. 같은 커밋의 develop CI(`Frontend CI`)가 성공해야 한다.
- **트리거**: 경로를 거르지 않고 모든 develop push에서 돌며, 새 실행이 앞선 실행을 취소한다. develop CI도 다음 push가 오면 앞선 실행을 취소하므로, 경로를 거르면 변경이 미리보기에 반영되지 않은 채 남을 수 있다.
- **수동 실행**: Actions에서 해당 workflow를 고르고 실행 브랜치를 `develop`으로 둔다.
- **job 구성**: 운영 배포와 같다. 토큰을 쓰는 job은 저장소 코드를 실행하지 않고, 저장소 코드를 실행하는 빌드 job에는 토큰을 주지 않는다. 세부 이유는 [web-deployment.md](./web-deployment.md) 「배포 흐름」을 따른다.
- **Vercel 프로젝트**: 앱마다 운영과 같은 설정의 미리보기 프로젝트를 BUNCH 팀에 둔다(Git 연결 없음). workflow가 프로젝트 이름을 확인해, 운영 프로젝트 ID를 잘못 넣어도 운영에 develop이 올라가지 않는다. 고정 주소는 로그인 없이 열린다(2026-12-19 어드민 확인).
- **공개 범위**: develop 기준 화면 코드(출시 전 화면, API 경로)는 누구나 받는다. 데이터 접근은 각 앱의 로그인이 막는다. 미리보기는 운영 서버가 아니라 개발 서버 데이터를 쓴다.

## GitHub environment `preview`

모든 미리보기 workflow가 같이 쓴다. Deployment branches를 「Selected branches」의 `develop` 하나로 제한한 **다음에** secret을 넣는다. 제한 없이 넣으면 write 권한자가 아무 브랜치의 workflow에서 토큰을 꺼낼 수 있다. 같은 이름의 저장소 secret도 두지 않는다.

| 종류   | 이름                  | 값                                                                                |
| ------ | --------------------- | --------------------------------------------------------------------------------- |
| secret | `VERCEL_TOKEN`        | 미리보기 전용으로 새로 만든 BUNCH 팀 Vercel 토큰(만료일 지정). 운영 토큰과 나눈다 |
| secret | `VERCEL_ORG_ID`       | BUNCH 팀 ID(운영과 같은 값)                                                       |
| 그 밖  | 앱별 프로젝트 ID·변수 | 각 앱 배포 문서                                                                   |

Vercel 토큰은 프로젝트 단위로 좁힐 수 없어, 미리보기 토큰으로도 운영 프로젝트를 배포·전환할 수 있다. 남는 위험과 대응은 `docs/workflows/ci-security.md`에 둔다. 토큰이 만료되면 새로 만들어 `VERCEL_TOKEN`만 바꾼다.

## 새 앱 붙이기

1. BUNCH 팀 Vercel에 운영과 같은 설정의 미리보기 프로젝트를 만든다(이름 `bunch-<앱>-dev`).
2. 운영 workflow를 바탕으로 `<앱>-preview-deploy.yml`을 만든다. 트리거·environment·브랜치 확인은 위 공통 규칙대로 둔다.
3. environment `preview`에 프로젝트 ID secret(`VERCEL_<앱>_PREVIEW_PROJECT_ID`)과 앱별 변수를 더한다. environment를 모든 앱이 같이 쓰므로 앱별 변수는 앱 이름을 붙여 두고(`<앱>_…`), workflow가 빌드 변수(`VITE_…` 등)로 넘긴다. 접두사 없는 이름을 쓰면 다른 앱 빌드에도 같은 값이 들어간다.
4. 피드백 위젯을 붙이면 봇 서버(`bunch-team-tools`)의 받는 사이트에 미리보기 주소를 더한다.
5. 위 표와 앱 배포 문서, `docs/workflows/ci.md` workflow 표를 갱신한다.
