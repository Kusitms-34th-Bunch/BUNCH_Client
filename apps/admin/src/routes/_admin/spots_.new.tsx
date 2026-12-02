import { createFileRoute } from '@tanstack/react-router';
import { validateSpotFormSearch } from '@/features/spots/search';
import { SpotRegisterPage } from '@/pages/spots/SpotRegisterPage';

// 목록(/spots) 안에 겹치지 않는 별도 화면이라 `spots_`로 목록 route의 자식에서 뺌
export const Route = createFileRoute('/_admin/spots_/new')({
  validateSearch: validateSpotFormSearch,
  component: SpotRegisterPage,
});
