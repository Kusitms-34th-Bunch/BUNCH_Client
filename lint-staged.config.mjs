export default {
  // 같은 파일을 고치는 명령의 동시 실행 방지: TS는 한 그룹에서 순서대로, 나머지는 겹치지 않는 glob으로 분리
  // Tailwind 표준 클래스 자동 수정(packages/design-system/scripts/check-tailwind-classes.mjs)
  '*.{ts,tsx}': [
    // 모바일 쉘 파일만 있으면 루트 설정이 제외해 검사 대상이 없음
    'oxlint --fix --no-error-on-unmatched-pattern',
    'pnpm --filter @app/design-system check:tailwind --fix',
    'oxfmt --no-error-on-unmatched-pattern',
  ],
  '!(*.ts|*.tsx)': 'oxfmt --no-error-on-unmatched-pattern',
};
