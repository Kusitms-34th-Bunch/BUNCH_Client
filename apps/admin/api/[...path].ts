// Vercel 함수: `/api/*`를 BFF로. 환경 변수는 서버 전용(Vercel 프로젝트 설정, `VITE_` 아님)
// Vercel은 함수를 파일별 .js로 바꿔 ESM으로 실행하므로 상대 import에 .js 필요(없으면 ERR_MODULE_NOT_FOUND)
import { handleBffRequest } from '../server/bff.js';

const handle = (request: Request) =>
  handleBffRequest(request, {
    apiBaseUrl: process.env.API_BASE_URL,
    kakaoRestApiKey: process.env.KAKAO_REST_API_KEY,
  });

export { handle as DELETE, handle as GET, handle as PATCH, handle as POST, handle as PUT };
