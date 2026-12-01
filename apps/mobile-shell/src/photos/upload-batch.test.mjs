import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addPhotos,
  clampBody,
  EMPTY_PROGRESS,
  isFinished,
  isOkStatus,
  settlePhoto,
  uploadFields,
  uploadPath,
} from './upload-batch.ts';

test('업로드 필드는 웹과 같은 규칙: 시각은 날짜가 있을 때만, 없는 값은 빼고 보낸다', () => {
  assert.deepEqual(
    uploadFields(
      {
        id: 'photo-a-1',
        capturedDate: '2026-12-02',
        capturedTime: '09:41:00',
        capturedUtcOffset: '+09:00',
        sourceType: 'CAMERA',
      },
      'batch-1',
      'a'.repeat(64),
    ),
    {
      uploadBatchId: 'batch-1',
      capturedDate: '2026-12-02',
      capturedTime: '09:41:00',
      capturedUtcOffset: '+09:00',
      sourceType: 'CAMERA',
      originalFileHash: 'a'.repeat(64),
    },
  );
  assert.deepEqual(
    uploadFields({ id: 'photo-a-2', capturedTime: '09:41:00' }, 'batch-1', undefined),
    {
      uploadBatchId: 'batch-1',
    },
  );
});

test('업로드 경로는 번치 ID를 인코딩한 BFF 경로', () => {
  assert.equal(uploadPath('42'), '/api/bunches/42/photos');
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
