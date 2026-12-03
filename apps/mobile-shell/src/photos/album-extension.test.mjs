import assert from 'node:assert/strict';
import { test } from 'node:test';
import { imageExtension } from './album-extension.ts';

const bytes = (...parts) =>
  Uint8Array.from(
    parts.flatMap((part) =>
      typeof part === 'string' ? [...part].map((c) => c.charCodeAt(0)) : part,
    ),
  );

test('파일 앞부분으로 jpg·png·webp·heic를 가린다', () => {
  assert.equal(imageExtension(bytes([0xff, 0xd8, 0xff, 0xe0])), 'jpg');
  assert.equal(imageExtension(bytes([0x89], 'PNG')), 'png');
  assert.equal(imageExtension(bytes('RIFF', [1, 2, 3, 4], 'WEBP')), 'webp');
  assert.equal(imageExtension(bytes([0, 0, 0, 24], 'ftypheic')), 'heic');
});

test('모르는 형식이나 짧은 내용은 undefined', () => {
  assert.equal(imageExtension(bytes('GIF89a')), undefined);
  assert.equal(imageExtension(bytes('RIFF', [1, 2, 3, 4], 'WAVE')), undefined);
  assert.equal(imageExtension(new Uint8Array()), undefined);
});
