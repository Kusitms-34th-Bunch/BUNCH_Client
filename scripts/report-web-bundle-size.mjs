import {
  appendFileSync,
  existsSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

// web 빌드 산출물의 클라이언트 JS 크기(gzip)를 기록하고 기준선보다 10% 넘게 커지면 경고(실패시키지 않음)
// `pnpm --filter @app/web analyze:bundle`로 남긴 .next/analyze/client.jsonl이 있으면 패키지·소스 폴더별 크기로 무엇이 커졌는지도 표로 남김
// 기준선: CI는 develop·main push 빌드가 `--update`로 저장한 결과를 캐시로 받아 비교(머지될 때마다 자동 갱신, 커밋하지 않음)
// 로컬 비교는 `pnpm --filter @app/web build`·`analyze:bundle` 뒤 `--update`로 내 기준선을 만든 다음 다시 빌드해 실행
const repositoryRoot = resolve(import.meta.dirname, '..');
const nextDir = resolve(repositoryRoot, 'apps/web/.next');
const baselinePath = resolve(repositoryRoot, 'apps/web/bundle-size-baseline.json');
const TOLERANCE = 0.1;

const manifestPath = join(nextDir, 'build-manifest.json');
if (!existsSync(manifestPath)) {
  console.log('apps/web 빌드 산출물이 없어 번들 크기를 측정하지 않습니다.');
  // 기준선 갱신을 요청했는데 측정하지 못했으면 실패로 알림
  process.exit(process.argv.includes('--update') ? 1 : 0);
}

const gzipSize = (file) => gzipSync(readFileSync(join(nextDir, file))).length;
const listJs = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return listJs(path);
    return name.endsWith('.js') ? [path] : [];
  });

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
// 모든 화면이 처음에 함께 받는 공통 JS: 프레임워크·런타임(rootMainFiles)과 root·(app) layout 청크
// polyfill은 nomodule이라 최신 브라우저·WebView가 받지 않아 제외
// layout 청크는 client reference manifest의 entryJSFiles에서 읽음(Turbopack 청크 이름은 해시라 파일명으로 못 찾음)
const layoutChunks = (() => {
  const manifestFile = join(nextDir, 'server/app/(app)/page_client-reference-manifest.js');
  // `globalThis.__RSC_MANIFEST["/(app)/page"] = {...};` 의 JSON 부분만 읽음(빌드 산출물 코드를 실행하지 않음)
  try {
    const text = readFileSync(manifestFile, 'utf8');
    const start = text.indexOf('= {', text.indexOf('__RSC_MANIFEST['));
    const end = text.lastIndexOf('}');
    const entries = JSON.parse(text.slice(start + 2, end + 1)).entryJSFiles ?? {};
    const files = Object.entries(entries)
      .filter(([key]) => /\/src\/app\/(?:\(app\)\/)?layout$/.test(key))
      .flatMap(([, list]) => list);
    if (start !== -1 && files.length > 0) return files;
  } catch {
    // 아래에서 경고·갱신 중단으로 알림
  }
  return null;
})();
// layout 청크를 못 읽으면 공통 첫 로드 JS가 프레임워크만으로 계산돼 조용히 줄어 보이므로 알림
if (layoutChunks === null) {
  console.log(
    '::warning title=웹 번들 크기::layout 청크를 client reference manifest에서 읽지 못해 공통 첫 로드 JS가 정확하지 않습니다.',
  );
  if (process.argv.includes('--update')) process.exit(1);
}
const shared = [...new Set([...(manifest.rootMainFiles ?? []), ...(layoutChunks ?? [])])].reduce(
  (sum, file) => sum + gzipSize(file),
  0,
);
// 화면별로 나뉜 청크까지 포함한 전체 클라이언트 JS
const total = listJs(join(nextDir, 'static/chunks')).reduce(
  (sum, path) => sum + gzipSync(readFileSync(path)).length,
  0,
);
// 모듈 경로를 패키지(node_modules 아래 이름) 또는 저장소 소스 폴더로 묶음
const ownerOf = (modulePath) => {
  const path = modulePath;
  const packages = [...path.matchAll(/node_modules\/((?:@[^/]+\/)?[^/]+)/g)];
  if (packages.length > 0) return packages.at(-1)[1];
  const source = path.match(/(?:^|\/)(src\/[^/\s]+(?:\/[^/\s]+)?|packages\/[^/\s]+)/);
  return source ? source[1] : 'other';
};
const analysisPath = join(nextDir, 'analyze/client.jsonl');
const owners = {};
if (existsSync(analysisPath)) {
  // 같은 모듈이 여러 route에 기록되므로 청크·모듈 쌍마다 한 번만 셈
  const seen = new Set();
  for (const line of readFileSync(analysisPath, 'utf8').split('\n')) {
    if (!line) continue;
    const part = JSON.parse(line);
    const key = `${part.filename}\n${part.source_path}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const owner = ownerOf(part.source_path);
    owners[owner] = (owners[owner] ?? 0) + part.compressed_size;
  }
}
// 1KB 미만은 기준선에서 빼 파일 크기를 줄임
const ownerSizes = Object.fromEntries(
  Object.entries(owners)
    .filter(([, size]) => size >= 1024)
    .sort(([, a], [, b]) => b - a),
);
const current = { sharedFirstLoadGzip: shared, totalClientJsGzip: total, owners: ownerSizes };

if (process.argv.includes('--update')) {
  // 분석 파일 없이 저장하면 패키지별 기준선이 비어 이후 모든 항목이 새로 커진 것으로 보임
  if (!existsSync(analysisPath)) {
    console.log(
      '.next/analyze/client.jsonl이 없습니다. pnpm --filter @app/web analyze:bundle 뒤 갱신하세요.',
    );
    process.exit(1);
  }
  writeFileSync(baselinePath, `${JSON.stringify(current, null, 2)}\n`);
  console.log(`기준선을 갱신했습니다: ${JSON.stringify(current)}`);
  process.exit(0);
}

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
// 기준선은 캐시에서 받으므로 읽지 못하거나 모양이 다르면 기준선 없음으로 처리(보고는 계속)
const readBaseline = () => {
  try {
    const parsed = JSON.parse(readFileSync(baselinePath, 'utf8'));
    return isObject(parsed) ? parsed : {};
  } catch {
    return {};
  }
};
const baseline = existsSync(baselinePath) ? readBaseline() : {};
const kb = (bytes) => `${(bytes / 1024).toFixed(1)} KB`;
const changes = [];
const rows = [
  ['공통 첫 로드 JS', 'sharedFirstLoadGzip'],
  ['전체 클라이언트 JS', 'totalClientJsGzip'],
].map(([label, key]) => {
  const base = baseline[key];
  const ratio = typeof base === 'number' && base > 0 ? (current[key] - base) / base : undefined;
  const over = ratio !== undefined && ratio > TOLERANCE;
  if (over) {
    console.log(
      `::warning title=웹 번들 크기::${label}가 기준선보다 ${(ratio * 100).toFixed(1)}% 커졌습니다(${kb(base)} → ${kb(current[key])}).`,
    );
  }
  const change =
    ratio === undefined ? '기준선 없음' : `${ratio >= 0 ? '+' : ''}${(ratio * 100).toFixed(1)}%`;
  changes.push(`${label} ${kb(current[key])} (${change}${over ? ' ⚠️' : ''})`);
  return `| ${label} | ${kb(current[key])} | ${typeof base === 'number' ? kb(base) : '-'} | ${change}${over ? ' ⚠️' : ''} |`;
});

const ownerRows = (entries) =>
  entries.map(
    ([owner, size, delta]) =>
      `| \`${owner}\` | ${kb(size)} | ${delta === undefined ? '-' : `${delta >= 0 ? '+' : ''}${kb(delta)}`} |`,
  );
const ownerSection = [];
let grownOwners = [];
if (Object.keys(ownerSizes).length > 0) {
  const baseOwners = isObject(baseline.owners) ? baseline.owners : {};
  const grown = Object.entries(ownerSizes)
    .map(([owner, size]) => [owner, size, size - (baseOwners[owner] ?? 0)])
    .filter(([, , delta]) => delta >= 1024)
    .sort(([, , a], [, , b]) => b - a)
    .slice(0, 10);
  grownOwners = grown;
  ownerSection.push(
    '### 기준선보다 많이 커진 항목',
    '',
    grown.length > 0
      ? ['| 패키지·소스 폴더 | 현재 | 증가 |', '| --- | --- | --- |', ...ownerRows(grown)].join(
          '\n',
        )
      : '1KB 넘게 커진 항목이 없습니다.',
    '',
    '### 가장 큰 항목',
    '',
    '| 패키지·소스 폴더 | 현재 | 기준선 대비 |',
    '| --- | --- | --- |',
    ...ownerRows(
      Object.entries(ownerSizes)
        .slice(0, 10)
        .map(([owner, size]) => [
          owner,
          size,
          owner in baseOwners ? size - baseOwners[owner] : undefined,
        ]),
    ),
    '',
  );
}

const summary = [
  '## 웹 번들 크기 (gzip)',
  '',
  '| 항목 | 현재 | 기준선 | 변화 |',
  '| --- | --- | --- | --- |',
  ...rows,
  '',
  ...ownerSection,
  '패키지·소스 폴더 크기는 모듈마다 따로 잰 gzip이라 합이 전체 크기와 맞지 않습니다. 증가량 비교용입니다.',
  '',
  `기준선은 base 브랜치(develop·main)에 머지된 최신 빌드 결과이고, 머지될 때마다 자동으로 갱신됩니다. ${TOLERANCE * 100}% 넘게 커지면 경고만 하고 실패시키지 않습니다.`,
  '',
].join('\n');

console.log(summary);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
// PR 결과 댓글용 짧은 요약(경로를 줄 때만): 두 크기와 1KB 넘게 커진 항목 3개까지, 자세한 표는 실행 Summary
if (process.env.BUNDLE_SIZE_REPORT) {
  const grownText = grownOwners
    .slice(0, 3)
    .map(([owner, , delta]) => `\`${owner}\` +${kb(delta)}`)
    .join(', ');
  const brief = [
    `**웹 번들 크기(gzip)**: ${changes.join(' · ')}`,
    ...(grownText ? [`커진 항목: ${grownText}`] : []),
  ].join('\n\n');
  writeFileSync(process.env.BUNDLE_SIZE_REPORT, `${brief}\n`);
}
