// 올릴 사진 줄이기. 어드민 배포(Vercel 함수)는 요청 본문이 4.5MB를 넘으면 서버에 닿기 전에 막혀서,
// 화면 규칙(JPG·PNG 10MB 이하, 기능명세 9.4.6)은 그대로 두고 큰 사진만 브라우저에서 JPEG로 다시 만들어 보냄(2026-12-03 사용자 결정)

/** 줄이지 않고 보내는 상한(multipart 머리·다른 파트 몫을 남김) */
export const UPLOAD_MAX_BYTES = 4 * 1024 * 1024;
/** 서버 상한(API 명세: 가로·세로 4096px 이하) */
export const UPLOAD_MAX_SIDE = 4096;

/** 줄여도 상한을 넘는 사진(배포 요청 한도에 막히므로 보내지 않음) */
export class PhotoTooLargeError extends Error {}

const QUALITIES = [0.9, 0.8, 0.7, 0.6] as const;
// 품질을 낮춰도 크면 한 변을 이만큼씩 줄임
const SHRINK_STEP = 0.8;
const MAX_ROUNDS = 6;

const toJpeg = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));

const jpegName = (name: string) => `${name.replace(/\.[^.]+$/, '') || 'photo'}.jpg`;

/**
 * 4MB·4096px 이하면 그대로, 넘으면 4096px 안으로 줄이고 JPEG 품질을 낮춰 4MB 아래로 맞춤
 * 투명한 PNG는 흰 바탕이 됨. 줄이지 못하면(디코딩 실패 등) 원본을 돌려주고, 크기 판단은 호출부가 함
 */
export async function shrinkPhoto(file: File): Promise<File> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return file;
  }
  try {
    const longest = Math.max(bitmap.width, bitmap.height);
    if (file.size <= UPLOAD_MAX_BYTES && longest <= UPLOAD_MAX_SIDE) return file;
    let scale = Math.min(1, UPLOAD_MAX_SIDE / longest);
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) return file;
    for (let round = 0; round < MAX_ROUNDS; round += 1) {
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      for (const quality of QUALITIES) {
        const blob = await toJpeg(canvas, quality);
        if (blob && blob.size <= UPLOAD_MAX_BYTES) {
          return new File([blob], jpegName(file.name), { type: 'image/jpeg' });
        }
      }
      scale *= SHRINK_STEP;
    }
    return file;
  } finally {
    bitmap.close();
  }
}
