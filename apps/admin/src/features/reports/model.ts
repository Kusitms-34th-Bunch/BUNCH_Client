import type { ReportResult } from '@/api/reports/types';
import type { ReportStatus, ReportTarget } from '@/api/types';

export { REPORT_RESULTS } from '@/api/reports/types';
export { REPORT_REASONS, REPORT_STATUSES } from '@/api/types';

/** 대상 유형 Dropdown 순서(기능명세 9.3.2 상세 동작 2) */
export const REPORT_TARGETS: readonly ReportTarget[] = ['bundle', 'comment', 'reply', 'bunch'];

/** 「조치」 탭 처리 결과 Dropdown 문구(기능명세 9.3.2 상세 동작 9) */
export const REPORT_RESULT_LABEL: Record<ReportResult, string> = {
  hidden: '숨김',
  deleted: '삭제',
  suspended: '이용 정지',
  auto: '자동 처리',
};

/** 필터·검색 없이 0건일 때 탭별 문구(기능명세 9.3.3 예외) */
export const EMPTY_TAB_TEXT: Record<ReportStatus, string> = {
  received: '접수된 신고가 없어요.',
  reviewing: '검토 중인 신고가 없어요.',
  actioned: '조치한 신고가 없어요.',
  dismissed: '기각한 신고가 없어요.',
};

/** 필터 결과 0건(기능명세 9.3.3 예외) */
export const EMPTY_FILTER_TEXT = {
  title: '조건에 맞는 신고가 없어요.',
  description: '필터를 바꿔 다시 확인해주세요.',
} as const;

/** 신고 수를 빨간 글씨로 강조하는 기준(기능명세 9.3.3 상세 동작 6) */
export const ALERT_REPORT_COUNT = 3;
/** 창이 낮아도 한 페이지에 보여 줄 최소 행 수(회원・번치 관리와 같음) */
export const MIN_ROWS_PER_PAGE = 4;
