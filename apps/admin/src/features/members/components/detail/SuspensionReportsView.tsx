import { ColorBadge } from '@app/design-system';
import { Dropdown } from '@app/design-system/admin';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useId, useRef, useState } from 'react';
import type { ReportReason, ReportStatus } from '@/api/types';
import { receivedReportsQueryOptions } from '@/api/suspensions/queries';
import { ErrorRetry } from '@/components/common/ErrorRetry';
import { focusIfLost, useRetryState } from '@/hooks/useRetryState';
import { formatDateTime, formatDateTimeParts } from '@/lib/format';
import { TEMPORARY_ERROR } from '@/lib/messages';
import { useLoadMoreOnScroll } from '../../hooks/useLoadMoreOnScroll';
import { bunchReportsHeader, WITHDRAWN_NAME, type ReportsHeader } from '../../lib/detailModel';
import {
  REPORT_REASON_LABEL,
  REPORT_REASONS,
  REPORT_STATUS_COLOR,
  REPORT_STATUS_LABEL,
  REPORT_STATUSES,
  TARGET_LABEL,
} from '../../model';

const Bar = () => (
  <span aria-hidden="true" className="typography-body-1-regular text-text-quinary">
    |
  </span>
);

const isOneOf = <T extends string>(values: readonly T[], value: string | null): value is T =>
  (values as readonly string[]).includes(value ?? '');

/** 상태 영역 문구와 화면에 보일지(0건만 보임, 받기 실패는 아래 다시 시도가 보임). 필터 결과 건수는 바뀔 때 화면 읽기가 읽음 */
const statusTextOf = (state: {
  loaded: boolean;
  failed: boolean;
  nextFailed: boolean;
  loading: boolean;
  allCount: number;
  shownCount: number;
  /** 사유 필터를 켜면 null(건수를 읽지 않음) */
  filteredCount: number | null;
}): { text: string; visible: boolean } => {
  if (!state.loaded) {
    return state.failed
      ? { text: TEMPORARY_ERROR, visible: false }
      : { text: '신고 내역을 불러오는 중', visible: false };
  }
  if (state.nextFailed) return { text: TEMPORARY_ERROR, visible: false };
  if (state.loading) return { text: '신고 내역을 불러오는 중', visible: false };
  // 0건 문구는 기능명세 9.2.5 예외(전체 0건은 보존 기간이 지나 파기된 경우)
  if (state.allCount === 0) return { text: '받은 신고가 없어요.', visible: true };
  if (state.shownCount === 0) return { text: '조건에 맞는 신고가 없어요.', visible: true };
  if (state.filteredCount === null) return { text: '', visible: false };
  return { text: `신고 ${state.filteredCount}건`, visible: false };
};

export type SuspensionReportsViewProps = {
  /** 상세에서 만든 머리말. 없으면(정지 이력이 없어 상세가 없는 번치) 응답의 번치 요약으로 그림 */
  header?: ReportsHeader | undefined;
  /** 신고 내역을 받을 대상(회원 탭이면 회원, 번치 탭이면 번치) */
  subject: 'members' | 'bunches';
  id: string;
};

/**
 * 회원·번치 신고 내역(화면설계서 6-2-1·6-5-1): 요약 · 처리 상태·신고 사유 필터 · 신고 카드 목록(최신순)
 * 서버가 필터로 거르고 50건씩 줌. 목록 끝이 보이면 다음 묶음을 이어 받음(기능명세 9.2.5·9.2.9)
 */
export function SuspensionReportsView({
  header: detailHeader,
  subject,
  id: targetId,
}: SuspensionReportsViewProps) {
  const id = useId();
  const [status, setStatus] = useState<ReportStatus | 'all'>('all');
  const [reason, setReason] = useState<ReportReason | 'all'>('all');
  const {
    data,
    isError,
    refetch,
    isPlaceholderData,
    isFetchNextPageError,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery(receivedReportsQueryOptions(subject, targetId, { status, reason }));
  // 첫 묶음을 다시 받는 동안에도 안내·버튼을 둬 누른 버튼의 초점을 지킴
  const retry = useRetryState({
    isError,
    hasData: data !== undefined && !isPlaceholderData,
    queryKey: `${subject}|${targetId}|${status}|${reason}`,
  });
  const listRef = useRef<HTMLUListElement>(null);
  const firstPage = data?.pages[0];
  const header =
    detailHeader ?? (firstPage?.bunch ? bunchReportsHeader(firstPage.bunch) : undefined);
  // 「다시 시도」를 보이는 동안은 대신 보여 주던 이전 조건의 카드를 숨김
  const reports = retry.showRetry ? [] : (data?.pages.flatMap((page) => page.items) ?? []);
  // 처리 상태별 건수는 필터와 관계없는 서버 값(「전체」는 합계)
  // 「다시 시도」를 보이는 동안은 이전 조건의 건수를 보이지 않음
  const statusCounts = retry.showRetry ? undefined : firstPage?.statusCounts;
  const countOf = (value: ReportStatus | 'all') => {
    if (statusCounts === undefined) return 0;
    if (value !== 'all') return statusCounts[value];
    return REPORT_STATUSES.reduce((sum, item) => sum + statusCounts[item], 0);
  };
  const allCount = countOf('all');
  // 필터 결과 건수. 기능명세는 처리 상태 건수만 정하고 서버도 상태별로만 세어 줘서, 사유 필터를 켜면 읽지 않음
  const filteredCount = reason === 'all' ? countOf(status) : null;

  const statusText = statusTextOf({
    loaded: data !== undefined,
    failed: isError,
    nextFailed: isFetchNextPageError,
    loading: isPlaceholderData || isFetchingNextPage,
    allCount,
    shownCount: reports.length,
    filteredCount,
  });

  // 필터를 바꾸는 중(이전 목록을 보여 주는 동안)·다음 묶음 실패 뒤에는 멈춤(같은 요청 반복 방지)
  const endRef = useLoadMoreOnScroll({
    enabled: hasNextPage && !isPlaceholderData && !isFetchNextPageError,
    loading: isFetchingNextPage,
    loadMore: () => void fetchNextPage(),
  });
  const statusItems = [
    { value: 'all', label: `전체(${allCount})` },
    ...REPORT_STATUSES.map((item) => ({
      value: item,
      label: `${REPORT_STATUS_LABEL[item]}(${countOf(item)})`,
    })),
  ];
  const reasonItems = [
    { value: 'all', label: '전체' },
    ...REPORT_REASONS.map((item) => ({ value: item, label: REPORT_REASON_LABEL[item] })),
  ];

  return (
    <div className="gap-s13 flex flex-col">
      {header ? (
        <div className="bg-surface-secondary rounded-r5 px-padding-p8 py-padding-p5 gap-s3 flex flex-col">
          <p className="gap-s3 flex items-start">
            <span className="typography-heading-1-semibold text-text-primary">{header.title}</span>
            <ColorBadge variant="weak" color={header.badge.color}>
              {header.badge.label}
            </ColorBadge>
          </p>
          <p className="typography-body-4-regular text-text-tertiary">{header.reportsSummary}</p>
        </div>
      ) : null}
      <div className="gap-s6 flex flex-col">
        <div className="gap-s3 flex items-end">
          <div className="gap-s2 flex flex-col">
            <span id={`${id}-status`} className="typography-caption-1-medium text-text-tertiary">
              처리 상태
            </span>
            <Dropdown
              aria-labelledby={`${id}-status`}
              size="sm"
              items={statusItems}
              value={status}
              onValueChange={(value) => setStatus(isOneOf(REPORT_STATUSES, value) ? value : 'all')}
              className="w-40"
            />
          </div>
          <div className="gap-s2 flex flex-col">
            <span id={`${id}-reason`} className="typography-caption-1-medium text-text-tertiary">
              신고 사유
            </span>
            <Dropdown
              aria-labelledby={`${id}-reason`}
              size="sm"
              items={reasonItems}
              value={reason}
              onValueChange={(value) => setReason(isOneOf(REPORT_REASONS, value) ? value : 'all')}
              className="w-40"
            />
          </div>
        </div>
        <p
          role="status"
          className={
            statusText.visible ? 'typography-body-3-regular text-text-quaternary' : 'sr-only'
          }
        >
          {statusText.text}
        </p>
        {retry.showRetry ? (
          // 화면 읽기에는 위 상태 영역이 알려 여기 글자는 읽히지 않게
          <ErrorRetry
            speech="hidden"
            onRetry={() => retry.retry(refetch, () => listRef.current)}
            retrying={retry.retrying}
          />
        ) : null}
        <ul
          ref={listRef}
          aria-label="신고 목록"
          aria-busy={isPlaceholderData}
          className="gap-s4 flex flex-col"
        >
          {reports.map((report) => (
            <li key={report.id}>
              {/* 누르면 신고 조회 및 처리의 그 신고 상세(기능명세 9.2.5·9.2.9 상세 동작 5) */}
              <Link
                to="/reports"
                search={{ report: report.reportId }}
                className="border-border-secondary rounded-r5 px-padding-p8 py-padding-p5 gap-s1 focus-visible:outline-border-brand flex cursor-pointer flex-col border focus-visible:outline-2"
              >
                <div className="flex items-center justify-between">
                  <span className="typography-body-3-semibold text-text-tertiary">
                    {TARGET_LABEL[report.target]}
                  </span>
                  <ColorBadge variant="weak" color={REPORT_STATUS_COLOR[report.status]}>
                    {REPORT_STATUS_LABEL[report.status]}
                  </ColorBadge>
                </div>
                <p className="typography-body-1-medium text-text-secondary">{report.content}</p>
                <div className="flex items-end justify-between">
                  <p className="gap-s3 typography-body-4-regular text-text-tertiary flex items-center">
                    {REPORT_REASON_LABEL[report.reason]}
                    <Bar />
                    {report.reporterBunch} (신고자: {report.reporterNickname ?? WITHDRAWN_NAME})
                    <Bar />
                    {formatDateTime(report.reportedAt)}
                  </p>
                  {report.action ? (
                    <p className="gap-s2 typography-body-4-semi-bold text-text-secondary flex items-center">
                      {formatDateTimeParts(report.action.at).date}
                      <Bar />
                      {report.action.label}
                    </p>
                  ) : null}
                </div>
              </Link>
            </li>
          ))}
        </ul>
        {hasNextPage ? <div ref={endRef} aria-hidden="true" className="h-px" /> : null}
        {/* 다음 묶음 실패 시 자동 재요청 없이 알리고 「다시 시도」로 이어 받음. 화면 읽기에는 위 상태 영역이 알림 */}
        {isFetchNextPageError ? (
          <ErrorRetry
            speech="hidden"
            // 이어 받으면 버튼이 사라져 초점은 목록으로
            onRetry={() => void fetchNextPage().then(() => focusIfLost(listRef.current))}
            retrying={isFetchingNextPage}
          />
        ) : null}
      </div>
    </div>
  );
}
