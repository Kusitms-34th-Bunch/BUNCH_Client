// 테스트 전용: 가짜 서버가 함께 쓰는 정지 목록 계산과 사유 문구(#714에서 src/api/fake.ts에서 옮김)

import type { ReportReason, Suspension, SuspensionSort, SuspensionStatus } from '@/api/types';

// 가짜 서버가 처리 이력 문장에 쓰는 사유(화면 문구 REPORT_REASON_LABEL과 같은 값)
export const FAKE_REASON_TEXT: Record<ReportReason, string> = {
  spam: '스팸',
  inappropriate: '음란・부적절한 내용',
  harassment: '괴롭힘・욕설',
  privacy: '개인정보 노출',
  etc: '기타',
};

/** 정지 이력 목록 한 줄의 공통 모양 */
type SuspensionRowLike = { suspension: Suspension; releasedAt: string | null };

const time = (iso: string) => new Date(iso).getTime();

/**
 * 상태 필터·정렬(기능명세 9.2.3 로직 4)
 * 최신순: 전체·정지 중은 정지 일시, 해제됨은 해제일 최신순 / 해제 임박순(정지 중만): 종료일이 빠른 순, 영구는 맨 뒤
 */
export const filterAndSortSuspensions = <T extends SuspensionRowLike>(
  rows: T[],
  status: SuspensionStatus,
  sort: SuspensionSort,
): T[] => {
  const filtered = rows.filter((row) =>
    status === 'all'
      ? true
      : status === 'suspended'
        ? row.releasedAt === null
        : row.releasedAt !== null,
  );
  if (sort === 'releaseSoon' && status === 'suspended') {
    const endOf = (row: T) =>
      row.suspension.endAt === null ? Number.POSITIVE_INFINITY : time(row.suspension.endAt);
    return filtered.sort((a, b) => endOf(a) - endOf(b));
  }
  const latestOf = (row: T) =>
    status === 'released' && row.releasedAt !== null
      ? time(row.releasedAt)
      : time(row.suspension.startAt);
  return filtered.sort((a, b) => latestOf(b) - latestOf(a));
};
