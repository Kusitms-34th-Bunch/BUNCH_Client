import { beforeEach, describe, expect, it } from 'vitest';
import { claimChunkReload, isChunkLoadError } from './chunkReload';

describe('isChunkLoadError', () => {
  it('배포 뒤 화면 조각 로드 실패만 가린다', () => {
    expect(isChunkLoadError(Object.assign(new Error('x'), { name: 'ChunkLoadError' }))).toBe(true);
    expect(isChunkLoadError(new Error('Loading CSS chunk 12 failed'))).toBe(true);
    expect(
      isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: /a.js')),
    ).toBe(true);
    expect(
      isChunkLoadError(new TypeError("Cannot read properties of undefined (reading 'id')")),
    ).toBe(false);
  });
});

describe('claimChunkReload', () => {
  beforeEach(() => sessionStorage.clear());

  it('30초 안에는 한 번만 허락한다', () => {
    expect(claimChunkReload(1_000)).toBe(true);
    expect(claimChunkReload(20_000)).toBe(false);
    expect(claimChunkReload(31_001)).toBe(true);
  });
});
