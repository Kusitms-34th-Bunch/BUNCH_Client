// TanStack no-void-query-fn 대체(oxlint JS 플러그인은 타입 정보가 없어 문법으로 판정, 결정 037)
// 함수 리터럴(조건식 `id ? fn : skipToken`·`as` 포함)만 검사. 함수 참조·호출 결과·void 함수 호출식은 못 잡음

const FUNCTION_TYPES = new Set(['ArrowFunctionExpression', 'FunctionExpression']);
const WRAPPERS = new Set(['TSAsExpression', 'TSSatisfiesExpression', 'TSNonNullExpression']);

const isNoValue = (node) =>
  !node ||
  (node.type === 'Identifier' && node.name === 'undefined') ||
  (node.type === 'UnaryExpression' && node.operator === 'void');

// 중첩 함수 안의 return은 세지 않음
const hasValueReturn = (node) => {
  if (!node || typeof node !== 'object') return false;
  if (node.type === 'ReturnStatement') return !isNoValue(node.argument);
  if (FUNCTION_TYPES.has(node.type) || node.type === 'FunctionDeclaration') return false;
  return Object.entries(node).some(
    ([key, value]) =>
      key !== 'parent' &&
      (Array.isArray(value) ? value.some(hasValueReturn) : value?.type && hasValueReturn(value)),
  );
};

// 조건식 양쪽과 타입 단언 안쪽까지 풀어 함수 리터럴만 모음
const functionsIn = (node) => {
  if (!node) return [];
  if (FUNCTION_TYPES.has(node.type)) return [node];
  if (WRAPPERS.has(node.type)) return functionsIn(node.expression);
  if (node.type === 'ConditionalExpression')
    return [...functionsIn(node.consequent), ...functionsIn(node.alternate)];
  return [];
};

/** @type {import('eslint').Rule.RuleModule} */
export const queryFnReturns = {
  meta: {
    type: 'problem',
    docs: { description: 'queryFn은 값을 돌려줌(undefined면 TanStack Query가 오류)' },
    messages: {
      noValue:
        'queryFn이 값을 돌려주지 않습니다. 데이터를 return하세요(없으면 null, TanStack Query는 undefined를 오류로 봄).',
    },
    schema: [],
  },
  create(context) {
    return {
      Property(node) {
        // `[queryFn]`처럼 변수로 계산한 키는 제외, `['queryFn']` 문자열 키는 검사
        if (node.computed && node.key.type !== 'Literal') return;
        const key = node.key.type === 'Identifier' ? node.key.name : node.key.value;
        if (key !== 'queryFn') return;
        for (const fn of functionsIn(node.value)) {
          const empty =
            fn.body.type === 'BlockStatement' ? !hasValueReturn(fn.body) : isNoValue(fn.body);
          if (empty) context.report({ node: fn, messageId: 'noValue' });
        }
      },
    };
  },
};
