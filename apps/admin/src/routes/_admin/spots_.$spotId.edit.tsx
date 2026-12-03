import { createFileRoute } from '@tanstack/react-router';
import { SpotEditPage } from '@/pages/spots/SpotEditPage';

// 목록 안에 겹치지 않는 별도 화면이라 `spots_`로 목록 route의 자식에서 제외
// 없는 스팟 ID는 notFound 없이 상세 요청 실패로 공통 오류
export const Route = createFileRoute('/_admin/spots_/$spotId/edit')({
  component: SpotEditPage,
});
