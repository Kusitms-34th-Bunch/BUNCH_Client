import { getRouteApi } from '@tanstack/react-router';
import { SpotFormScreen } from '@/features/spots/components/form/SpotFormScreen';

const routeApi = getRouteApi('/_admin/spots_/$spotId/edit');

/** 번치 스팟 수정 화면(기능명세 9.4.13 상세 동작 3) */
export function SpotEditPage() {
  const { spotId } = routeApi.useParams();
  return <SpotFormScreen key={spotId} kind="edit" spotId={spotId} />;
}
