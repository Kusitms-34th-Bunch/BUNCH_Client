// TODO(API 연결 전 임시, #661): 가짜 요청 공통 부품. API가 나오면 이 파일과 함께 지움
import type { ReportReason, Suspension, SuspensionSort, SuspensionStatus } from './types';

export const FAKE_DELAY_MS = 400;

/** 조회는 signal로 끊을 수 있게(실제 요청과 같은 시그니처) */
export const wait = (signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const abort = () => reject(new DOMException('요청 취소', 'AbortError'));
    if (signal?.aborted) {
      abort();
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, FAKE_DELAY_MS);
    const onAbort = () => {
      clearTimeout(timer);
      abort();
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });

// 처리 이력 내용은 서버가 문장으로 준다고 보고 임시 데이터에서만 씀(화면 문구 REPORT_REASON_LABEL과 같은 값)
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

/** 페이지 자르기 */
export const paginate = <T>(rows: T[], page: number, size: number) => ({
  items: rows.slice((page - 1) * size, page * size),
  total: rows.length,
  pageCount: Math.max(1, Math.ceil(rows.length / size)),
});
