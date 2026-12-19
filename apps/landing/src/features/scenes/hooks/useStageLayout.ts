import { useSyncExternalStore } from 'react';
import { STAGE_QUERY, type StageLayout } from '../lib/stage';

const WATCHED_QUERIES = [STAGE_QUERY.desktop, STAGE_QUERY.reducedMotion];

const subscribe = (onChange: () => void) => {
  const lists = WATCHED_QUERIES.map((query) => window.matchMedia(query));
  lists.forEach((list) => list.addEventListener('change', onChange));
  return () => lists.forEach((list) => list.removeEventListener('change', onChange));
};

const getLayout = (): StageLayout =>
  window.matchMedia(STAGE_QUERY.desktop).matches ? 'desktop' : 'mobile';

const getIsStill = () => window.matchMedia(STAGE_QUERY.reducedMotion).matches;

/** 지금 창에 맞는 배치와 동작 줄이기 여부. 화면 크기를 모르는 서버 렌더에서는 배치가 `null` */
export function useStageLayout() {
  const layout = useSyncExternalStore<StageLayout | null>(subscribe, getLayout, () => null);
  const isStill = useSyncExternalStore(subscribe, getIsStill, () => false);
  return { layout, isStill };
}
