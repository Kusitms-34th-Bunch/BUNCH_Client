import { NextResponse, type NextRequest } from 'next/server';
import { crossSiteResponse, isCrossSiteMutation } from '@/shared/api/server/crossSite';

/** BFF 요청(`/api/*`)의 CSRF 검사를 한 곳에서 처리(docs/architecture/api-boundary.md) */
export function proxy(request: NextRequest) {
  if (isCrossSiteMutation(request)) return crossSiteResponse();
  return NextResponse.next();
}

// 검사 대상 요청(다른 사이트·형제 서브도메인)에서만 실행(#773)
// 그 밖의 값·헤더 없는 요청은 검사 결과가 항상 통과라 실행 생략
export const config = {
  matcher: [
    {
      source: '/api/:path*',
      has: [{ type: 'header', key: 'sec-fetch-site', value: '(cross-site|same-site)' }],
    },
  ],
};
