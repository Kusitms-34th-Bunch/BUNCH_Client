import { createFileRoute } from '@tanstack/react-router';
import { SpotEditPage } from '@/pages/spots/SpotEditPage';

// 목록(/spots) 안에 겹치지 않는 별도 화면이라 `spots_`로 목록 route의 자식에서 뺌
// 없는 스팟 ID는 상세 요청이 실패해 화면이 공통 오류를 보여 줌
export const Route = createFileRoute('/_admin/spots_/$spotId/edit')({
  component: SpotEditPage,
});
