// ESLint import/no-duplicates(prefer-inline) 대체: 같은 모듈의 `import type`과 다른 import를 인라인 type으로 합치기(결정 037)
// oxlint import/no-duplicates는 `import type` 선언을 따로 셈. 네임스페이스·부수 효과 import는 합칠 수 없어 제외

// 기본값 type import(`import type X from`)는 인라인 type으로 못 옮겨 제외
const mergeable = (node) =>
  node.specifiers.length > 0 &&
  node.specifiers.every(
    (s) =>
      s.type !== 'ImportNamespaceSpecifier' &&
      !(node.importKind === 'type' && s.type === 'ImportDefaultSpecifier'),
  );

/** @type {import('eslint').Rule.RuleModule} */
export const noSplitTypeImport = {
  meta: {
    type: 'suggestion',
    docs: { description: '같은 모듈의 type import는 한 import 안의 인라인 type으로' },
    messages: {
      split: "'{{source}}'의 import type을 다른 import와 합쳐 `import { x, type Y }`로 씁니다.",
    },
    schema: [],
  },
  create(context) {
    const bySource = new Map();
    return {
      ImportDeclaration(node) {
        if (!mergeable(node)) return;
        const list = bySource.get(node.source.value) ?? [];
        list.push(node);
        bySource.set(node.source.value, list);
      },
      'Program:exit'() {
        for (const [source, nodes] of bySource) {
          // type 선언끼리의 중복은 import/no-duplicates가 잡아 값 import와 섞인 경우만 보고
          if (nodes.length < 2 || nodes.every((n) => n.importKind === 'type')) continue;
          for (const node of nodes.filter((n) => n.importKind === 'type'))
            context.report({ node, messageId: 'split', data: { source } });
        }
      },
    };
  },
};
