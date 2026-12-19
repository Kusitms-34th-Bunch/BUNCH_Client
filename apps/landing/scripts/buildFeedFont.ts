import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import subsetFont from 'subset-font';
import { FEED_COPY } from '../src/features/scenes/carousel/feedCopy.ts';

// 예약 글꼴 이름이 있어 수정본은 이름을 바꿔야 함(결정 013). 표 크기가 바뀌지 않게 글자 수가 같은 이름 사용
const RESERVED_NAME = 'Pretendard';
const FONT_NAME = 'BunchFeedS';
const RENAMED_IDS = new Set([1, 3, 4, 6, 16]);
const OUTPUT = new URL('../src/app/fonts/', import.meta.url);

const { author, time, place, date, titles } = FEED_COPY;
const FONTS = [
  { weight: 'Regular', text: time + place + date },
  { weight: 'SemiBold', text: author + titles.join('') },
];

const toUtf16 = (text: string) => Buffer.from(text, 'utf16le').swap16();

const TRADEMARK = ' is a trademark';

const replaceName = (target: Buffer) => {
  const pairs = [
    [Buffer.from(RESERVED_NAME), Buffer.from(FONT_NAME)],
    [toUtf16(RESERVED_NAME), toUtf16(FONT_NAME)],
  ] as const;
  pairs.forEach(([from, to]) => {
    for (let at = target.indexOf(from); at >= 0; at = target.indexOf(from, at + 1)) {
      const end = at + from.length;
      const next = target.toString('latin1', end, end + TRADEMARK.length);
      if (next !== TRADEMARK) to.copy(target, at);
    }
  });
};

const getChecksum = (table: Buffer) => {
  let sum = 0;
  for (let at = 0; at < table.length; at += 4)
    sum =
      (sum + Buffer.concat([table.subarray(at, at + 4), Buffer.alloc(3)]).readUInt32BE(0)) >>> 0;
  return sum;
};

/** 글꼴 이름 항목과 CFF 안의 이름만 바꾸고 저작권·상표 표기는 유지 */
function renameFont(font: Buffer) {
  const tableCount = font.readUInt16BE(4);
  for (let index = 0; index < tableCount; index += 1) {
    const entry = 12 + index * 16;
    const tag = font.toString('latin1', entry, entry + 4);
    const offset = font.readUInt32BE(entry + 8);
    const table = font.subarray(offset, offset + font.readUInt32BE(entry + 12));

    if (tag === 'CFF ') replaceName(table);
    if (tag === 'name') {
      const storage = table.readUInt16BE(4);
      for (let record = 0; record < table.readUInt16BE(2); record += 1) {
        const at = 6 + record * 12;
        if (!RENAMED_IDS.has(table.readUInt16BE(at + 6))) continue;
        const start = storage + table.readUInt16BE(at + 10);
        replaceName(table.subarray(start, start + table.readUInt16BE(at + 8)));
      }
    }
    font.writeUInt32BE(getChecksum(table), entry + 4);
  }
  return font;
}

const source = process.argv[2];
if (!source)
  throw new Error('Pretendard-Regular.otf와 Pretendard-SemiBold.otf가 있는 폴더를 적어 주세요');

for (const { weight, text } of FONTS) {
  const original = readFileSync(join(source, `${RESERVED_NAME}-${weight}.otf`));
  const renamed = renameFont(await subsetFont(original, text, { targetFormat: 'sfnt' }));
  writeFileSync(
    new URL(`feedText-${weight}.woff2`, OUTPUT),
    await subsetFont(renamed, text, { targetFormat: 'woff2' }),
  );
}
