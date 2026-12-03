import assert from 'node:assert/strict';
import { test } from 'node:test';
import { albumExtension } from './album-extension.ts';

test('주소 경로의 이미지 확장자를 쓴다(서명 쿼리는 무시)', () => {
  assert.equal(albumExtension('https://cdn.example.com/photos/a.webp?X-Amz-Signature=1'), 'webp');
  assert.equal(albumExtension('https://cdn.example.com/photos/a.JPG'), 'jpg');
});

test('확장자가 없거나 이미지가 아니면 jpg', () => {
  assert.equal(albumExtension('https://cdn.example.com/photos/a'), 'jpg');
  assert.equal(albumExtension('https://cdn.example.com/photos/a.exe'), 'jpg');
  assert.equal(albumExtension('not a url'), 'jpg');
});
