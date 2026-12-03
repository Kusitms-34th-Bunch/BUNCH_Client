import { ColorBadge } from '@app/design-system';
import { Dropdown } from '@app/design-system/admin';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useEffect, useId, useRef, useState } from 'react';
import type { ReportReason, ReportStatus } from '@/api/types';
import { receivedReportsQueryOptions } from '@/api/suspensions/queries';
import { formatDateTime, formatDateTimeParts } from '@/lib/format';
import { TEMPORARY_ERROR } from '@/lib/messages';
import { WITHDRAWN_NAME, type SuspensionDetailModel } from '../../lib/detailModel';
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

/** 상태 영역 문구와 화면에 보일지(받기 실패·0건만 보임). 필터 결과 건수는 바뀔 때 화면 읽기가 읽음 */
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
      ? { text: TEMPORARY_ERROR, visible: true }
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
  model: SuspensionDetailModel;
  /** 신고 내역을 받을 대상(회원 탭이면 회원, 번치 탭이면 번치) */
  subject: 'members' | 'bunches';
  id: string;
};

/**
 * 회원·번치 신고 내역(화면설계서 6-2-1·6-5-1): 요약 · 처리 상태·신고 사유 필터 · 신고 카드 목록(최신순)
 * 서버가 필터로 거르고 50건씩 줌. 목록 끝이 보이면 다음 묶음을 이어 받음(기능명세 9.2.5·9.2.9)
 */
export function SuspensionReportsView({
  model,
  subject,
  id: targetId,
}: SuspensionReportsViewProps) {
  const id = useId();
  const [status, setStatus] = useState<ReportStatus | 'all'>('all');
  const [reason, setReason] = useState<ReportReason | 'all'>('all');
  const {
    data,
    isError,
    isPlaceholderData,
    isFetchNextPageError,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery(receivedReportsQueryOptions(subject, targetId, { status, reason }));
  const firstPage = data?.pages[0];
  const reports = data?.pages.flatMap((page) => page.items) ?? [];
  // 처리 상태별 건수는 필터와 관계없는 서버 값(「전체」는 합계)
  const statusCounts = firstPage?.statusCounts;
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

  // 목록 끝 표시가 보이기 조금 전에 다음 묶음. 필터를 바꾸는 중(이전 목록을 보여 주는 동안)·다음 묶음 실패 뒤에는 멈춤(같은 요청 반복 방지)
  const autoLoad = hasNextPage && !isPlaceholderData && !isFetchNextPageError;
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const end = endRef.current;
    if (!end || !autoLoad) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting) && !isFetchingNextPage) {
          void fetchNextPage();
        }
      },
      { rootMargin: '0px 0px 200px 0px' },
    );
    observer.observe(end);
    return () => observer.disconnect();
  }, [autoLoad, isFetchingNextPage, fetchNextPage]);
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
      <div className="bg-surface-secondary rounded-r5 px-padding-p8 py-padding-p5 gap-s3 flex flex-col">
        <p className="gap-s3 flex items-start">
          <span className="typography-heading-1-semibold text-text-primary">{model.title}</span>
          <ColorBadge variant="weak" color={model.badge.color}>
            {model.badge.label}
          </ColorBadge>
        </p>
        <p className="typography-body-4-regular text-text-tertiary">{model.reportsSummary}</p>
      </div>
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
        <ul aria-label="신고 목록" aria-busy={isPlaceholderData} className="gap-s4 flex flex-col">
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
        {/* 다음 묶음을 받을 때 쓰는 목록 끝 표시 */}
        {hasNextPage ? <div ref={endRef} aria-hidden="true" className="h-px" /> : null}
        {/* 다음 묶음을 받지 못하면 자동으로 다시 받지 않고 알림(필터를 바꾸거나 다시 열면 처음부터). 다시 시도 버튼은 기획 문구가 없어 두지 않음 */}
        {isFetchNextPageError ? (
          // 화면 읽기에는 위 상태 영역이 알려 여기서는 숨김(두 번 읽히지 않게)
          <p aria-hidden="true" className="typography-body-3-regular text-text-quaternary">
            {TEMPORARY_ERROR}
          </p>
        ) : null}
      </div>
    </div>
  );
}
