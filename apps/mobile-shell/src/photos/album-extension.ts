const startsWith = (bytes: Uint8Array, signature: readonly number[], offset = 0) =>
  signature.every((byte, index) => bytes[offset + index] === byte);
const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0));

/**
 * 내려받은 이미지 앞부분(12바이트)으로 본 실제 형식의 확장자. 모르면 undefined
 * 저장 API가 확장자로 형식을 판단하는데 주소에는 확장자가 없을 수 있어 내용으로 정함(서버가 webp로 바꿔 줌)
 */
export function imageExtension(header: Uint8Array): string | undefined {
  if (startsWith(header, [0xff, 0xd8, 0xff])) return 'jpg';
  if (startsWith(header, [0x89, 0x50, 0x4e, 0x47])) return 'png';
  if (startsWith(header, ascii('RIFF')) && startsWith(header, ascii('WEBP'), 8)) return 'webp';
  if (
    startsWith(header, ascii('ftyp'), 4) &&
    ['heic', 'heix'].some((brand) => startsWith(header, ascii(brand), 8))
  ) {
    return 'heic';
  }
  return undefined;
}
