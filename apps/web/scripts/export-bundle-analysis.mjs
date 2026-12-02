// 번들 크기 보고(scripts/report-web-bundle-size.mjs)가 쓰는 모듈별 크기를 .next/analyze/client.jsonl로 기록
// Turbopack 전용 `next analyze`(빌드 산출물과 별도로 분석만 함)에서 클라이언트 청크에 든 모듈만 남김(결정 038)
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const webRoot = fileURLToPath(new URL('..', import.meta.url));
const nextBin = createRequire(import.meta.url).resolve('next/dist/bin/next');
const CLIENT_CHUNKS = '[client-fs]/_next/static/chunks/';

const run = (args) => {
  const result = spawnSync(process.execPath, [nextBin, ...args], {
    cwd: webRoot,
    encoding: 'utf8',
    maxBuffer: 1024 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  if (result.status !== 0) process.exit(result.status ?? 1);
  return result.stdout;
};

run(['analyze', '--output']);
const lines = run(['analyze', 'export'])
  .split('\n')
  .filter((line) => {
    if (!line) return false;
    const record = JSON.parse(line);
    return record.type === 'part' && record.filename?.startsWith(CLIENT_CHUNKS);
  });
// 출력 형식이 바뀌어 비면 빈 기준선이 저장되지 않게 실패(CI의 기준선 갱신도 이 파일이 없으면 멈춤)
if (lines.length === 0) {
  console.error('next analyze 출력에서 클라이언트 청크 모듈을 찾지 못했습니다(출력 형식 확인).');
  process.exit(1);
}
mkdirSync(`${webRoot}/.next/analyze`, { recursive: true });
writeFileSync(`${webRoot}/.next/analyze/client.jsonl`, `${lines.join('\n')}\n`);
console.log(`클라이언트 모듈 ${lines.length}개를 .next/analyze/client.jsonl에 기록`);
