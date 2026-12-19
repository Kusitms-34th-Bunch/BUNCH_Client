// check-ai-review-payload 확인. 실행: node --test .github/scripts/check-ai-review-payload.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkPayload } from './check-ai-review-payload.mjs';

// 폭 없는 공백·하이픈 변형. 포맷터가 실제 문자로 바꾸지 않게 코드값으로 둠
const ZWSP = String.fromCodePoint(0x200b);
const NB_HYPHEN = String.fromCodePoint(0x2011);
const MINUS = String.fromCodePoint(0x2212);

const body = '## Summary\n\n요약\n\n## Code Review\n\n추가로 남길 inline comment는 없습니다.';
const comment = (text) => ({ path: 'a.ts', line: 1, side: 'RIGHT', body: text });
const check = (payload, secret) => checkPayload(JSON.stringify(payload), secret);

test('정상 payload는 필요한 필드만 남기고 멘션을 무력화한다', () => {
  const { error, payload } = check({
    body: `${body} @team &#64;KyeongJooni`,
    leak: 'x',
    comments: [{ ...comment('@KyeongJooni 확인'), note: 'x' }],
  });
  assert.equal(error, undefined);
  assert.deepEqual(Object.keys(payload), ['body', 'comments']);
  assert.deepEqual(Object.keys(payload.comments[0]), ['path', 'line', 'side', 'body']);
  assert.equal(/@[A-Za-z]/.test(payload.body), false);
  assert.equal(payload.comments[0].body.startsWith(`@${ZWSP}KyeongJooni`), true);
});

test('비밀 값 모양 문자열은 이스케이프·폭 없는 문자·하이픈 변형·공백을 써도 막는다', () => {
  assert.ok(check({ body: `${body} sk-ant-oat01-abc`, comments: [] }).error);
  assert.ok(
    checkPayload(`{"body":"${body.replace(/\n/g, '\\n')} \\u0073k-ant-x","comments":[]}`).error,
  );
  assert.ok(check({ body, comments: [comment(`s${ZWSP}k-ant-x`)] }).error);
  assert.ok(check({ body, comments: [comment(`sk${NB_HYPHEN}ant${MINUS}x`)] }).error);
  assert.ok(check({ body, comments: [comment('sk- ant-x')] }).error);
  assert.ok(check({ body, comments: [comment(`ghs_${'a'.repeat(30)}`)] }).error);
});

test('실제 비밀 값이 들어 있으면 형태를 바꿔도 막는다', () => {
  const secret = `sk-ant-oat01-${'Ab3'.repeat(20)}`;
  const tail = secret.slice(-30).split('').join(' ');
  assert.ok(check({ body: `${body} ${tail}`, comments: [] }, secret).error);
  assert.equal(check({ body, comments: [] }, secret).error, undefined);
});

test('형식이 맞지 않거나 코멘트가 너무 많으면 막는다', () => {
  assert.ok(checkPayload('not json').error);
  assert.ok(check({ comments: [] }).error);
  assert.ok(check({ body, comments: [{ ...comment('x'), line: '1' }] }).error);
  assert.ok(check({ body, comments: [{ ...comment('x'), path: ['a'] }] }).error);
  assert.ok(check({ body, comments: Array.from({ length: 11 }, () => comment('x')) }).error);
});
