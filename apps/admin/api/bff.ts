// Vercel 함수: `/api/*`를 BFF로(vercel.json rewrite가 모든 `/api/*`를 이 함수로 보냄. 함수는 원래 경로를 그대로 받음)
// 파일 이름 catch-all(`[...path]`)은 Next.js가 아니면 한 단계 경로만 받아 `/api/v1/admin/me`가 404였음(2026-12-03 운영 배포 실패). 환경 변수는 서버 전용(Vercel 프로젝트 설정, `VITE_` 아님)
// Vercel은 함수를 파일별 .js로 바꿔 ESM으로 실행하므로 상대 import에 .js 필요(없으면 ERR_MODULE_NOT_FOUND)
import { handleBffRequest } from '../server/bff.js';

const handle = (request: Request) =>
  handleBffRequest(request, {
    apiBaseUrl: process.env.API_BASE_URL,
    kakaoRestApiKey: process.env.KAKAO_REST_API_KEY,
  });

export { handle as DELETE, handle as GET, handle as PATCH, handle as POST, handle as PUT };
