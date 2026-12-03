// 사진 앨범이 받는 이미지 확장자
const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'heic']);

/**
 * 앨범 저장용 임시 파일 확장자: 이미지 주소 경로의 확장자(서버가 webp로 바꿔 줌), 알 수 없으면 jpg
 * 저장 API가 확장자를 요구하고 그 확장자로 형식을 판단함
 */
export function albumExtension(url: string): string {
  try {
    const name = new URL(url).pathname.split('/').pop() ?? '';
    const dot = name.lastIndexOf('.');
    const extension = dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
    return IMAGE_EXTENSIONS.has(extension) ? extension : 'jpg';
  } catch {
    return 'jpg';
  }
}
