import type { ReportAction } from '@/api/reports/types';
import type { SuspensionPeriod } from '@/api/types';

/** 내부 메모 최대 글자 수(기능명세 9.3.5 로직 5) */
export const MEMO_MAX_LENGTH = 200;
/** 정지 기간 기본값(기능명세 9.3.5 상세 동작 2, 9.3.12 상세 동작 4) */
export const DEFAULT_PERIOD: SuspensionPeriod = 30;

export type ProcessDraft = {
  action: ReportAction | null;
  period: SuspensionPeriod;
  memo: string;
};

export const EMPTY_PROCESS_DRAFT: ProcessDraft = { action: null, period: DEFAULT_PERIOD, memo: '' };
