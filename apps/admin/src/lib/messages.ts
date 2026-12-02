/** 요청 실패 공통 문구(기능명세 9.1·9.2 예외 처리) */
export const TEMPORARY_ERROR = '일시적인 오류가 발생했어요. 다시 시도해 주세요.';

/** 보는 사이 자동 조치돼 신고를 처리하지 못했을 때(기능명세 9.3.3 예외) */
export const AUTO_CLOSED_TEXT = {
  author_deleted: '작성자가 삭제해 자동으로 조치 처리됐어요.',
  author_withdrawn: '작성자가 탈퇴해 자동으로 조치 처리됐어요.',
  bunch_deleted: '번치가 삭제돼 자동으로 조치 처리됐어요.',
} as const;
