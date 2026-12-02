import type { ColorBadgeColor } from '@app/design-system';
import type { ReportReason, ReportStatus, ReportTarget, SuspensionPeriod } from '@/api/types';

// 신고 처리 상태·사유·대상 유형의 화면 문구와 Badge 색. 회원・번치 관리와 신고 조회 및 처리가 함께 씀

export const REPORT_STATUS_LABEL: Record<ReportStatus, string> = {
  received: '접수',
  reviewing: '검토 중',
  actioned: '조치',
  dismissed: '기각',
};

// Figma: 접수 주황(신고 목록), 검토 중 brand(회원 신고 내역 카드), 조치 초록(조치 탭 목록 8377:113692, 2026-12-02 사용자 확인), 기각은 Figma에 없어 회색
// 같은 배지라 목록·상세·신고 내역 카드 모두 같은 색(신고 내역 카드 Figma 인스턴스의 주황 「조치」는 따르지 않음)
export const REPORT_STATUS_COLOR: Record<ReportStatus, ColorBadgeColor> = {
  received: 'orange',
  reviewing: 'brand',
  actioned: 'green',
  dismissed: 'gray',
};

export const REPORT_REASON_LABEL: Record<ReportReason, string> = {
  spam: '스팸',
  inappropriate: '음란・부적절한 내용',
  harassment: '괴롭힘・욕설',
  privacy: '개인정보 노출',
  etc: '기타',
};

export const TARGET_LABEL: Record<ReportTarget, string> = {
  bundle: '번들',
  comment: '댓글',
  reply: '답글',
  bunch: '번치',
};

/** 정지 기간 문구(「7일」·「30일」·「영구」, 처리 이력·처리 결과) */
export const suspensionPeriodLabel = (period: SuspensionPeriod) =>
  period === 'permanent' ? '영구' : `${period}일`;
