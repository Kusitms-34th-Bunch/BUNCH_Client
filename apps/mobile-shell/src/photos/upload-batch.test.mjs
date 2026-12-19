import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addPhotos,
  clampBody,
  EMPTY_PROGRESS,
  isFinished,
  isOkStatus,
  isStorageUrl,
  parsePresignResults,
  presignBody,
  presignPath,
  settlePhoto,
  storedUpload,
} from './upload-batch.ts';

const HASH = 'a'.repeat(64);
const UPLOAD_ID = '6f1c2b8e-1d2a-4c3b-9e4f-5a6b7c8d9e0f';

test('presign 본문: 가공 파일 크기·해시를 담고, 시각은 날짜가 있을 때만, 없는 값은 뺀다', () => {
  const body = JSON.parse(
    presignBody('batch-1', [
      {
        clientKey: 'photo-a-1',
        photo: {
          id: 'photo-a-1',
          capturedDate: '2026-12-02',
          capturedTime: '09:41:00',
          capturedUtcOffset: '+09:00',
          sourceType: 'CAMERA',
        },
        prepared: {
          uri: 'file:///a.jpg',
          size: 1234,
          fileHash: HASH,
          originalFileHash: 'b'.repeat(64),
          width: 1,
          height: 1,
        },
      },
      {
        clientKey: 'photo-a-2',
        photo: { id: 'photo-a-2', capturedTime: '09:41:00' },
        prepared: { uri: 'file:///b.jpg', size: 99, width: 1, height: 1 },
      },
    ]),
  );
  assert.deepEqual(body, {
    uploadBatchId: 'batch-1',
    photos: [
      {
        clientKey: 'photo-a-1',
        contentType: 'image/jpeg',
        contentLength: 1234,
        fileHash: HASH,
        originalFileHash: 'b'.repeat(64),
        capturedDate: '2026-12-02',
        capturedTime: '09:41:00',
        capturedUtcOffset: '+09:00',
        sourceType: 'CAMERA',
      },
      { clientKey: 'photo-a-2', contentType: 'image/jpeg', contentLength: 99 },
    ],
  });
});

test('presign 경로는 번치 ID를 인코딩한 BFF 경로', () => {
  assert.equal(presignPath('42'), '/api/bunches/42/photos/presign/batch');
});

test('presign 응답은 성공 envelope의 사진별 결과만 받고, 형식이 틀리면 없음', () => {
  const results = [
    {
      clientKey: 'a',
      status: 'PRESIGNED',
      uploadId: UPLOAD_ID,
      presignedUrl: 'https://r2.example/x',
      headers: { 'Content-Type': 'image/jpeg' },
    },
    { clientKey: 'b', status: 'READY', uploadId: null, photoId: 7, result: 'ALREADY_UPLOADED' },
  ];
  assert.deepEqual(
    parsePresignResults(JSON.stringify({ success: true, data: { results }, error: null })),
    results,
  );
  assert.equal(parsePresignResults('{"success":false,"data":null}'), undefined);
  assert.equal(parsePresignResults('<html>'), undefined);
  // 형식이 틀린 항목만 빠짐(그 사진만 실패)
  assert.deepEqual(
    parsePresignResults(
      JSON.stringify({
        success: true,
        data: { results: [{ clientKey: 'x', status: 'DONE' }, results[1]] },
      }),
    ),
    [results[1]],
  );
});

test('저장소 주소는 백엔드가 고정한 R2 호스트의 https만', () => {
  const R2 = 'https://67e6dbcbc1d362cf8d959c8b3131593f.r2.cloudflarestorage.com';
  assert.equal(isStorageUrl(`${R2}/bunch-dev/x.jpg?X-Amz-Signature=1&X-Amz-Expires=21600`), true);
  assert.equal(isStorageUrl('https://other.r2.cloudflarestorage.com/x'), false);
  assert.equal(isStorageUrl(`${R2}.evil.example/x`), false);
  // RN의 URL 파서가 호스트를 다르게 읽을 수 있는 모양
  assert.equal(isStorageUrl('https://evil.com\\.r2.cloudflarestorage.com/x'), false);
  assert.equal(isStorageUrl(`${R2}/x?a=b@evil.com`), false);
  assert.equal(isStorageUrl(R2.replace('https', 'http') + '/x'), false);
  assert.equal(isStorageUrl(R2.replace('https://', 'https://user:pw@') + '/x'), false);
  assert.equal(isStorageUrl('file:///etc/passwd'), false);
  assert.equal(isStorageUrl(null), false);
});

test('웹에 넘기는 사진 상태는 주소·서명 헤더를 빼고 null 값은 필드를 뺀다', () => {
  assert.deepEqual(
    storedUpload({
      clientKey: 'a',
      status: 'PRESIGNED',
      uploadId: UPLOAD_ID,
      presignedUrl: 'https://r2.example/x',
      headers: { 'x-amz-checksum-sha256': 'y' },
      photoId: null,
      result: null,
      errorCode: null,
    }),
    { status: 'PRESIGNED', uploadId: UPLOAD_ID },
  );
  assert.deepEqual(storedUpload({ clientKey: 'b', status: 'FAILED', errorCode: 'PHOTO_002' }), {
    status: 'FAILED',
    errorCode: 'PHOTO_002',
  });
  // bridge 계약 상한(64자)에 맞춰 자름
  assert.equal(
    storedUpload({ clientKey: 'c', status: 'FAILED', errorCode: 'E'.repeat(80) }).errorCode?.length,
    64,
  );
});

test('응답 본문은 계약 상한까지만 넘긴다', () => {
  assert.equal(clampBody('{"ok":true}', 100), '{"ok":true}');
  assert.equal(clampBody('x'.repeat(200), 100).length, 100);
});

test('여러 묶음을 합쳐 세고, 모두 응답받으면 끝난 것으로 본다', () => {
  let progress = addPhotos(EMPTY_PROGRESS, 2);
  progress = addPhotos(progress, 1);
  progress = settlePhoto(progress, true);
  progress = settlePhoto(progress, false);
  assert.deepEqual(progress, { total: 3, settled: 2, failed: 1 });
  assert.equal(isFinished(progress), false);
  progress = settlePhoto(progress, true);
  assert.equal(isFinished(progress), true);
  // 넘치게 셀 수 없음
  assert.equal(settlePhoto(progress, true).settled, 3);
  assert.equal(isFinished(EMPTY_PROGRESS), false);
});

test('2xx만 성공으로 센다', () => {
  assert.equal(isOkStatus(201), true);
  assert.equal(isOkStatus(409), false);
  assert.equal(isOkStatus(500), false);
});
