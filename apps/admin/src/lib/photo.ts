// 백엔드가 가로·세로 4096px를 넘는 사진을 거절해(SpotImageStorage) 넘을 때만 브라우저에서 줄여 보냄
// 용량(10MB, 기능명세 9.4.6)은 고를 때 화면이 검사하고, EXIF는 백엔드가 다시 저장하며 지움

/** 서버 상한(가로·세로 4096px 이하) */
const UPLOAD_MAX_SIDE = 4096;
/** 서버 상한(파일 10MB 이하). 줄인 JPEG가 넘으면 품질을 낮춰 다시 만듦 */
const UPLOAD_MAX_BYTES = 10 * 1024 * 1024;
const QUALITIES = [0.9, 0.8, 0.7] as const;

const jpegName = (name: string) => `${name.replace(/\.[^.]+$/, '') || 'photo'}.jpg`;

const toJpeg = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));

/**
 * 긴 변을 4096px에 맞춰 JPEG로. 투명한 PNG는 흰 바탕이 됨
 * 줄이지 못하면 원본을 돌려주고 판정은 서버가 함(거절되면 공통 오류 토스트)
 */
export async function fitPhoto(file: File): Promise<File> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return file;
  }
  try {
    const longest = Math.max(bitmap.width, bitmap.height);
    if (longest <= UPLOAD_MAX_SIDE) return file;
    const scale = UPLOAD_MAX_SIDE / longest;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) return file;
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of QUALITIES) {
      const blob = await toJpeg(canvas, quality);
      if (!blob) return file;
      if (blob.size <= UPLOAD_MAX_BYTES) {
        return new File([blob], jpegName(file.name), { type: 'image/jpeg' });
      }
    }
    return file;
  } finally {
    bitmap.close();
  }
}
