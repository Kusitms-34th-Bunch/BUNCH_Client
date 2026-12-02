// Next no-location-assign-relative-destination 대체(원 규칙은 oxlint가 전역 변수를 scope 목록에 넣지 않아 동작 안 함, 결정 037)
// location.assign('/x')·location.href = '/x'처럼 상대 주소로 이동하면 차단(앱 안 이동은 router 사용)

const ABSOLUTE_URL = /^(?:[a-z][\d+.a-z-]*:|\/\/)/i;
const GLOBAL_PREFIXES = new Set(['window', 'globalThis', 'document', 'self']);

const isNamed = (node, name) =>
  node.type === 'MemberExpression' &&
  (node.computed
    ? node.property.type === 'Literal' && node.property.value === name
    : node.property.type === 'Identifier' && node.property.name === name);

const locationRoot = (node) => {
  if (node.type === 'Identifier' && node.name === 'location') return node;
  if (
    isNamed(node, 'location') &&
    node.object.type === 'Identifier' &&
    GLOBAL_PREFIXES.has(node.object.name)
  )
    return node.object;
  return null;
};

// 지역 선언이 없는 이름만 전역으로 봄
const isGlobal = (sourceCode, identifier) => {
  for (let scope = sourceCode.getScope(identifier); scope; scope = scope.upper) {
    const variable = scope.set.get(identifier.name);
    if (variable && variable.defs.length > 0) return false;
  }
  return true;
};

// 원 규칙처럼 선언 초기값과, 읽기 직전까지 마지막으로 대입한 값을 따라감
const lastWrite = (sourceCode, identifier) => {
  for (let scope = sourceCode.getScope(identifier); scope; scope = scope.upper) {
    const variable = scope.set.get(identifier.name);
    const def = variable?.defs.at(-1);
    if (!def) continue;
    if (def.type !== 'Variable') return null;
    let value = def.node.init ?? null;
    for (const ref of variable.references) {
      if (ref.identifier.range[0] >= identifier.range[0]) break;
      if (ref.isWrite() && ref.writeExpr && ref.writeExpr !== def.node.init) value = ref.writeExpr;
    }
    return value;
  }
  return null;
};

const stringPrefix = (sourceCode, node, seen = new Set()) => {
  if (!node || seen.has(node)) return null;
  seen.add(node);
  if (node.type === 'Literal') return typeof node.value === 'string' ? node.value : null;
  if (node.type === 'TemplateLiteral') {
    const head = node.quasis[0]?.value;
    return head ? (head.cooked ?? head.raw) : null;
  }
  if (node.type === 'BinaryExpression' && node.operator === '+')
    return stringPrefix(sourceCode, node.left, seen);
  if (node.type === 'Identifier')
    return stringPrefix(sourceCode, lastWrite(sourceCode, node), seen);
  return null;
};

/** @type {import('eslint').Rule.RuleModule} */
export const noLocationAssignRelative = {
  meta: {
    type: 'problem',
    docs: { description: '앱 안 이동은 location 대신 router 사용' },
    messages: {
      relative:
        '`{{expression}}`로 앱 안 주소에 이동하지 않습니다. 렌더 중에는 redirect(), 이벤트에서는 useRouter().push()를 씁니다.',
    },
    schema: [],
  },
  create(context) {
    const { sourceCode } = context;
    const check = (target, value, node) => {
      const root = locationRoot(target);
      if (!root || !isGlobal(sourceCode, root)) return;
      const prefix = stringPrefix(sourceCode, value);
      if (prefix !== null && !ABSOLUTE_URL.test(prefix))
        context.report({
          node,
          messageId: 'relative',
          data: {
            expression: sourceCode.getText(
              node.type === 'CallExpression' ? node.callee : node.left,
            ),
          },
        });
    };
    return {
      CallExpression(node) {
        if (isNamed(node.callee, 'assign') && node.arguments[0]?.type !== 'SpreadElement')
          check(node.callee.object, node.arguments[0], node);
      },
      AssignmentExpression(node) {
        if (isNamed(node.left, 'href')) check(node.left.object, node.right, node);
      },
    };
  },
};
