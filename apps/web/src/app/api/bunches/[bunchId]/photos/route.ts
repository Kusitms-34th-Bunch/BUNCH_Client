import { NextResponse, type NextRequest } from 'next/server';
import { proxyToBackend } from '@/shared/api/server/backendProxy';
import { createAuthorizedRoute } from '@/shared/api/server/createAuthorizedRoute';
import { uploadPhotoThroughPresign } from '@/shared/api/server/photoUpload';

type Params = { bunchId: string };

const notFound = () =>
  NextResponse.json(
    { message: '지원하지 않는 경로입니다.', code: 'BFF_NOT_FOUND' },
    { status: 404 },
  );

/** 사진함 업로드: multipart 1건을 받아 presign·저장소 PUT·complete를 대신 처리하고 기존 응답 모양으로 돌려줌(#778) */
export const POST = createAuthorizedRoute<Params>(async ({ accessToken, body, params }) => {
  // 숫자 id만(`..` 같은 조각이 백엔드 경로를 바꾸지 못하게)
  if (!/^\d+$/.test(params.bunchId)) return notFound();
  if (!(body instanceof FormData)) {
    return NextResponse.json(
      { message: '사진 업로드 요청 형식이 올바르지 않습니다.', code: 'BFF_INVALID_REQUEST' },
      { status: 400 },
    );
  }
  const data = await uploadPhotoThroughPresign({
    bunchId: params.bunchId,
    form: body,
    accessToken,
  });
  return NextResponse.json(
    { success: true, data, error: null },
    { headers: { 'cache-control': 'private, no-store' } },
  );
});

// 같은 주소의 사진 목록 조회 등은 범용 프록시 그대로(이 파일이 catch-all보다 우선이라 위임)
const proxy = async (request: NextRequest, { params }: { params: Promise<Params> }) =>
  proxyToBackend(request, ['bunches', (await params).bunchId, 'photos']);

export { proxy as DELETE, proxy as GET, proxy as PATCH, proxy as PUT };

// 함수 실행 상한: 업로드 처리 대기(45초)를 배포처가 먼저 끊지 않게
export const maxDuration = 60;
