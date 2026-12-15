import { afterEach, describe, expect, it, vi } from 'vitest';
import { fitPhoto } from './photo';

const MB = 1024 * 1024;
const photo = (name = 'shot.png') => new File([new Uint8Array(8)], name, { type: 'image/png' });

// 테스트 환경에는 이미지 디코더와 canvas가 없어 크기만 가진 사진과 그리기 도구를 흉내 냄
const decodeAs = (width: number, height: number) => {
  const close = vi.fn();
  vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue({ width, height, close }));
  return close;
};

const drawn: { width: number; height: number }[] = [];
const stubContext = () =>
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    () =>
      ({
        fillRect: vi.fn(),
        // 그린 크기를 기록
        drawImage: (_image: unknown, _x: number, _y: number, width: number, height: number) =>
          drawn.push({ width, height }),
      }) as unknown as CanvasRenderingContext2D,
  );
/** 품질별로 차례대로 돌려줄 결과 */
const stubJpeg = (...blobs: (Blob | null)[]) => {
  const toBlob = vi.spyOn(HTMLCanvasElement.prototype, 'toBlob');
  for (const blob of blobs) toBlob.mockImplementationOnce((callback) => callback(blob));
  return toBlob;
};
const jpegOf = (bytes: number) => new Blob([new Uint8Array(bytes)], { type: 'image/jpeg' });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  drawn.length = 0;
});

describe('fitPhoto', () => {
  it('긴 변이 4096px 이하면 원본을 그대로 보낸다', async () => {
    const close = decodeAs(4096, 3000);
    stubContext();
    const file = photo();
    await expect(fitPhoto(file)).resolves.toBe(file);
    expect(drawn).toHaveLength(0);
    expect(close).toHaveBeenCalled();
  });

  it.each([
    [6000, 3000, { width: 4096, height: 2048 }],
    [3000, 6000, { width: 2048, height: 4096 }],
  ])('%i×%i 사진은 비율을 지켜 긴 변 4096px의 JPEG로 바꾼다', async (width, height, size) => {
    const close = decodeAs(width, height);
    stubContext();
    const toBlob = stubJpeg(jpegOf(10));
    const fitted = await fitPhoto(photo('shot.png'));
    expect(drawn).toEqual([size]);
    expect(toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/jpeg', 0.9);
    expect(fitted).toMatchObject({ name: 'shot.jpg', type: 'image/jpeg', size: 10 });
    expect(close).toHaveBeenCalled();
  });

  it('줄인 JPEG가 10MB를 넘으면 품질을 낮춰 다시 만든다', async () => {
    decodeAs(8000, 6000);
    stubContext();
    const toBlob = stubJpeg(jpegOf(10 * MB + 1), jpegOf(9 * MB));
    const fitted = await fitPhoto(photo());
    expect(toBlob).toHaveBeenLastCalledWith(expect.any(Function), 'image/jpeg', 0.8);
    expect(fitted.size).toBe(9 * MB);
  });

  it('읽거나 줄이지 못하면 원본을 보내고 판정은 서버에 맡긴다', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new Error('decode')));
    const broken = photo();
    await expect(fitPhoto(broken)).resolves.toBe(broken);

    const close = decodeAs(5000, 5000);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const noCanvas = photo();
    await expect(fitPhoto(noCanvas)).resolves.toBe(noCanvas);
    expect(close).toHaveBeenCalled();

    vi.restoreAllMocks();
    decodeAs(5000, 5000);
    stubContext();
    stubJpeg(null);
    const failed = photo();
    await expect(fitPhoto(failed)).resolves.toBe(failed);

    decodeAs(5000, 5000);
    stubJpeg(jpegOf(11 * MB), jpegOf(11 * MB), jpegOf(11 * MB));
    const tooBig = photo();
    await expect(fitPhoto(tooBig)).resolves.toBe(tooBig);
  });
});
