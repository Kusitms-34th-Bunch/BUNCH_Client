import type { ColorBadgeColor } from '@app/design-system';
import type { ReportReason, ReportStatus, ReportTarget, SuspensionPeriod } from '@/api/types';

export const REPORT_STATUS_LABEL: Record<ReportStatus, string> = {
  received: '접수',
  reviewing: '검토 중',
  actioned: '조치',
  dismissed: '기각',
};

// 조치 초록은 조치 탭 목록(Figma 8377:113692) 기준, 기각은 Figma에 없어 회색
// 신고 내역 카드 Figma 인스턴스의 주황 「조치」는 따르지 않고 모든 화면 같은 색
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

export const suspensionPeriodLabel = (period: SuspensionPeriod) =>
  period === 'permanent' ? '영구' : `${period}일`;
