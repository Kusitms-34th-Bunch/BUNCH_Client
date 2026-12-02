import { describe, expect, it } from 'vitest';

const { metadata } = await import('./layout');

describe('root layout metadata', () => {
  it('상대 경로 공유 이미지를 운영 주소 기준으로 바꾼다', () => {
    expect(String(metadata.metadataBase)).toBe('https://app.bunch.kr/');
  });
});
