import localFont from 'next/font/local';

// Spoqa Han Sans Neo 3.3.0 공식 서브셋(SIL OFL 1.1, 수정 없음). 랜딩 시안 전용 글꼴이라 앱의 Pretendard와 다름(결정 042)
// 여기 적은 굵기는 모두 미리 받으므로 첫 화면이 쓰는 것만 등록. Bold는 쓰는 장면에서 preload 없이 따로 등록
export const spoqaHanSansNeo = localFont({
  src: [
    { path: './SpoqaHanSansNeo-Regular.woff2', weight: '400' },
    { path: './SpoqaHanSansNeo-Medium.woff2', weight: '500' },
  ],
  display: 'swap',
});
