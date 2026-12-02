# 정적 분석

`static-analysis.yml`은 SonarQube Cloud로 코드를 스캔해 CodeQL·oxlint와 별도로 보안 취약점·버그·보안 hotspot을 한 번 더 알린다(#708). 머지를 막는 것은 CodeQL(`docs/workflows/ci.md` 「필수 체크」)이고, 이 workflow는 결과만 알린다. 분석 범위는 저장소 루트의 `sonar-project.properties`다. 테스트는 테스트로만 보고, 빌드 산출물과 생성물(아이콘·OpenAPI 타입·route tree·토큰 CSS), 쉘 네이티브 모듈의 iOS 코드는 뺀다. ObjC는 빌드 래퍼 없이 분석하면 스캔이 실패해 C 계열 분석을 끈다.

- 요금제: Free 플랜이다. 공개 저장소는 줄 수 제한 없이 분석하고 라이선스 조건이 없다. 기본 브랜치(`develop`)와 그 대상 PR만 분석하고, Quality Gate는 기본 Gate(Sonar way)만 쓸 수 있다(2026-12-03 공식 문서 기준). 저장소 라이선스 도입은 추후 논의한다.
- Quality Gate: Sonar way(새 코드 기준)라 기존 코드의 문제로는 실패하지 않는다. 새 코드 커버리지 80% 조건은 커버리지를 보내지 않으면 0%로 실패해서 `sonar.coverage.exclusions=**`로 커버리지 계산에서 모든 파일을 뺀다. 커버리지를 보내기 시작하면 이 줄을 지운다. 중복률·유지보수성 조건은 남아 있다.
- 분석 범위: `develop` 대상 PR과 `develop` push에서 돈다. `main` 대상 릴리스 PR은 Free 플랜에서 분석되지 않고, develop에서 이미 본 변경이라 돌리지 않는다.
- 알림만 하는 이유: 머지 차단은 CodeQL이 맡고, SonarQube는 같은 영역을 다른 규칙으로 한 번 더 알린다(2026-12-03 결정). Gate 결과를 기다리지 않아 job은 스캔이 끝나면 통과하고, Gate 결과는 SonarQube Cloud GitHub App의 PR check·댓글로 본다. 그 check도 필수로 두지 않는다.
- OSS 플랜으로 옮길 때: Gate·규칙을 직접 고르거나(예: 새 코드의 신뢰성·보안 등급과 보안 hotspot 검토만) 정적 분석을 막는 체크로 올리려면, 저장소에 오픈소스 라이선스를 둔 뒤 OSS 플랜(무료)을 쓴다. 기존 조직은 OSS로 바꿀 수 없어 조직을 지우고, 조직 만들기 화면 아래쪽의 OSS 링크로 다시 만든다. 분석 이력은 사라지고 조직 키는 새로 정해질 수 있다(workflow는 키를 인증 단계에서 받아 바꿀 것이 없음). OSS에서는 `sonar.coverage.exclusions=**` 대신 커버리지 조건이 없는 Gate를 쓸 수 있다.
- 막는 체크로 올릴 때: Gate를 직접 만들 수 있는 플랜(OSS)이 먼저 필요하다. 그 뒤 스캔에 `sonar.qualitygate.wait=true`를 넣고 job을 필수 체크로 지정한다. 이때 fork PR은 건너뛰지 말고 실패시켜야 하고(건너뛰면 통과로 표시돼 우회 경로가 됨), `sonar-project.properties`의 제외 경로가 판정을 바꾸므로 CODEOWNERS에 따로 적는다.
- 분석 방식: CI 분석이다. 자동 분석(Automatic Analysis)은 모노레포와 커버리지를 지원하지 않고, 자동 분석이 켜져 있으면 CI 분석이 실패한다(2026-12-03 공식 문서 기준). 의존성을 설치하지 않고 스캔해서, tsconfig가 `extends`하는 `@app/ts-config`·`expo/tsconfig.base`를 찾지 못했다는 분석 경고가 나온다. 분석은 계속되지만 타입 정보를 쓰는 규칙 일부가 덜 정확하다. 고치려면 인증 단계 앞에 `pnpm install --frozen-lockfile --ignore-scripts`를 둔다(후속).
- 인증: 저장소에 토큰 secret을 두지 않는 secretless 분석이다. job이 GitHub OIDC 토큰을 받아(`id-token: write`) `sonarqube-auth-action`이 이 저장소에 연결된 프로젝트의 30분짜리 토큰으로 바꾸고, 조직 키·프로젝트 키도 이 action이 넘긴다. 이 저장소의 어떤 workflow·브랜치든 같은 토큰을 받을 수 있다(`docs/workflows/ci-security.md` 「변조 가드와 CODEOWNERS」).
- 건너뛰기: Dependabot이 시작한 실행(`github.actor`)과 fork PR(OIDC 토큰을 받지 못함)은 건너뛴다. 건너뛰어도 job은 통과로 표시되니, 분석 여부는 실행 로그의 notice로 본다. 프로젝트 연결이나 secretless 설정이 빠지면 인증 단계가 실패한다.
- 스캔 action은 다른 서드파티 action처럼 커밋 SHA로 고정한다.

저장소 관리자가 SonarQube Cloud와 GitHub에서 한 번 설정한다(코드로는 확인할 수 없다).

1. SonarQube Cloud에 GitHub 조직으로 로그인해 조직을 만들고 Free 플랜으로 둔다(기본 버튼은 Team 체험으로 만들어지고 체험이 끝나면 Free가 됨. OSS로 만들었으면 Billing의 Modify plan으로 Free로 옮김). 이 저장소만 프로젝트로 가져오고 새 저장소 자동 가져오기는 끈다(GitHub App에 모든 저장소 권한을 주지 않게).
2. 프로젝트의 Administration → Analysis Method에서 자동 분석을 끈다.
3. 조직 설정의 Analysis에서 「Enable secretless analysis for GitHub Actions」를 켠다(기본은 꺼짐). 토큰 secret과 저장소 변수는 만들지 않는다.
4. GitHub의 `develop`·`main` ruleset에 **Require code scanning results**를 추가한다(도구 CodeQL, 보안 경고 High or higher, 경고 Errors).
