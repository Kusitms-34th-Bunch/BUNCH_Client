import localFont from 'next/font/local';

// 폰 화면 속 글자. 앱 화면을 옮긴 시안이라 Pretendard 수정본 사용(SIL OFL 1.1, 이름 변경)
// 카드에 나오는 글자만 담았으므로 `feedCopy.ts`를 바꾸면 `font:build`로 다시 만들어야 함
export const feedText = localFont({
  src: [
    { path: './feedText-Regular.woff2', weight: '400' },
    { path: './feedText-SemiBold.woff2', weight: '600' },
  ],
  display: 'swap',
  preload: false,
});
