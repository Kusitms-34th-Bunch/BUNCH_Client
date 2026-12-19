import localFont from 'next/font/local';

// Spoqa Han Sans Neo 3.3.0 공식 서브셋(SIL OFL 1.1, 수정 없음). 랜딩 시안 전용 글꼴이라 앱의 Pretendard와 다름(결정 042)
export const spoqaHanSansNeo = localFont({
  src: [
    { path: './SpoqaHanSansNeo-Light.woff2', weight: '300' },
    { path: './SpoqaHanSansNeo-Regular.woff2', weight: '400' },
    { path: './SpoqaHanSansNeo-Medium.woff2', weight: '500' },
    { path: './SpoqaHanSansNeo-Bold.woff2', weight: '700' },
  ],
  display: 'swap',
});
