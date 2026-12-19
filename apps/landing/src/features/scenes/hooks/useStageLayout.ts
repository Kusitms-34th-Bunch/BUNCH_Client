import { useSyncExternalStore } from 'react';
import { STAGE_QUERY, type StageLayout } from '../lib/stage';

const WATCHED_QUERIES = [STAGE_QUERY.desktop, STAGE_QUERY.reducedMotion];

const subscribe = (onChange: () => void) => {
  const lists = WATCHED_QUERIES.map((query) => window.matchMedia(query));
  lists.forEach((list) => list.addEventListener('change', onChange));
  return () => lists.forEach((list) => list.removeEventListener('change', onChange));
};

const getSnapshot = (): StageLayout | null => {
  if (window.matchMedia(STAGE_QUERY.reducedMotion).matches) return null;
  return window.matchMedia(STAGE_QUERY.desktop).matches ? 'desktop' : 'mobile';
};

/** 지금 창에 맞는 배치. 화면 크기를 모르는 서버 렌더와 동작 줄이기 설정에서는 `null` */
export const useStageLayout = () =>
  useSyncExternalStore<StageLayout | null>(subscribe, getSnapshot, () => null);
