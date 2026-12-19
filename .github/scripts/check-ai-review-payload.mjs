// AI 리뷰 payload 검사·정리(ai-fix.yml의 review·review-publish job). 통과하면 필요한 필드만 남기고 멘션을 무력화해 같은 파일에 다시 씀
// 실행: node .github/scripts/check-ai-review-payload.mjs <payload.json>. AI_REVIEW_SECRET이 있으면 그 값이 들어갔는지도 확인
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const MAX_BYTES = 60_000;
const MAX_COMMENTS = 10;
// 구독 토큰·GitHub 토큰·개인 키 모양. ponytail: 모양 검사라 쪼개거나 다른 문자로 바꾼 값은 못 잡음(best-effort)
const SECRET_PATTERN =
  /sk-ant-|gh[opsu]_[a-z0-9]{20,}|github_pat_|x-access-token|BEGIN[A-Z]*PRIVATEKEY/i;
// 하이픈처럼 보이는 문자와 폭 없는 공백. 포맷터가 이스케이프를 보이지 않는 실제 문자로 바꾸지 않게 코드값으로 둠
const ZWSP = String.fromCodePoint(0x200b);
const DASHES = new RegExp(String.raw`[\u2010-\u2015\u2212\uFE58\uFE63\uFF0D]`, 'g');

const isComment = (comment) =>
  typeof comment?.path === 'string' &&
  typeof comment.body === 'string' &&
  Number.isInteger(comment.line) &&
  ['LEFT', 'RIGHT'].includes(comment.side);

// 폭 없는 문자·호환 문자·공백·하이픈 변형으로 패턴을 피하지 못하게 정규화
const normalize = (text) =>
  text
    .normalize('NFKC')
    .replace(/\p{Cf}/gu, '')
    .replace(DASHES, '-')
    .replace(/\s+/g, '');
const alnum = (text) => text.normalize('NFKC').replace(/[^a-z0-9]/gi, '');

// 봇 이름으로 사람·팀 알림이 가지 않게 @ 뒤에 폭 없는 공백 삽입(HTML entity 포함)
const defuse = (text) =>
  text.replace(/&#(?:64|x40);/gi, '@').replace(/@(?=[A-Za-z0-9])/g, `@${ZWSP}`);

export function checkPayload(raw, secret = '') {
  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    return { error: 'payload가 JSON이 아님' };
  }
  if (typeof payload?.body !== 'string') return { error: 'body가 없음' };
  const comments = payload.comments ?? [];
  if (!Array.isArray(comments) || !comments.every(isComment)) {
    return {
      error: 'inline 코멘트 형식이 맞지 않음(path·body 문자열, line 정수, side LEFT·RIGHT)',
    };
  }
  if (comments.length > MAX_COMMENTS) return { error: `inline 코멘트가 ${MAX_COMMENTS}개를 넘음` };

  // 다시 쓸 필드만 남겨 검사하지 않은 값이 공개 artifact로 나가지 않게 함
  const cleaned = {
    body: payload.body,
    comments: comments.map(({ path, line, side, body }) => ({ path, line, side, body })),
  };
  const texts = [cleaned.body, ...cleaned.comments.flatMap(({ path, body }) => [path, body])];
  if (texts.some((text) => SECRET_PATTERN.test(normalize(text)))) {
    return { error: '비밀 값 모양 문자열이 있음' };
  }
  // 실제 값 비교. 영숫자만 남긴 뒤 끝 24자가 들어 있는지
  const secretTail = alnum(secret).slice(-24);
  if (secretTail.length === 24 && texts.some((text) => alnum(text).includes(secretTail))) {
    return { error: '비밀 값이 들어 있음' };
  }

  return {
    payload: {
      body: defuse(cleaned.body),
      comments: cleaned.comments.map((comment) => ({ ...comment, body: defuse(comment.body) })),
    },
  };
}

// 상대 경로·한글 경로로 실행해도 직접 실행으로 판별
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const path = process.argv[2];
  if (!path) {
    console.error('payload 경로가 필요함');
    process.exit(1);
  }
  if (statSync(path).size > MAX_BYTES) {
    console.error(`::error::payload가 ${MAX_BYTES}바이트를 넘음. 게시하지 않음`);
    process.exit(1);
  }
  const result = checkPayload(readFileSync(path, 'utf8'), process.env.AI_REVIEW_SECRET ?? '');
  if (result.error) {
    console.error(`::error::${result.error}. 게시하지 않음`);
    process.exit(1);
  }
  const output = JSON.stringify(result.payload);
  // 멘션 무력화로 늘어난 크기도 같은 상한
  if (Buffer.byteLength(output) > MAX_BYTES) {
    console.error(`::error::정리한 payload가 ${MAX_BYTES}바이트를 넘음. 게시하지 않음`);
    process.exit(1);
  }
  writeFileSync(path, output);
}
