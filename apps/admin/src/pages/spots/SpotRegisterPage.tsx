import { getRouteApi } from '@tanstack/react-router';
import { SpotRegisterScreen } from '@/features/spots/components/form/SpotRegisterScreen';

const routeApi = getRouteApi('/_admin/spots_/new');

/** 번치 스팟 등록 화면(기능명세 9.4.5). 임시 저장 행에서 오면 그 값을 채워 이어서 작성 */
export function SpotRegisterPage() {
  const { draft } = routeApi.useSearch();
  return <SpotRegisterScreen draft={draft ?? null} />;
}
