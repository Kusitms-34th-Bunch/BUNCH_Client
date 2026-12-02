import { ColorBadge } from '@app/design-system';
import { Dropdown } from '@app/design-system/admin';
import { Link } from '@tanstack/react-router';
import { useId, useState } from 'react';
import { formatDateTime, formatDateTimeParts } from '@/lib/format';
import type { SuspensionDetailModel } from '../../lib/detailModel';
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

export type SuspensionReportsViewProps = { model: SuspensionDetailModel };

/** 회원·번치 신고 내역(화면설계서 6-2-1·6-5-1): 요약 · 처리 상태·신고 사유 필터 · 신고 카드 목록(최신순) */
export function SuspensionReportsView({ model }: SuspensionReportsViewProps) {
  const { reports: allReports } = model;
  const id = useId();
  const [status, setStatus] = useState('all');
  const [reason, setReason] = useState('all');

  const countOf = (value: string) =>
    value === 'all'
      ? allReports.length
      : allReports.filter((report) => report.status === value).length;
  const statusItems = [
    { value: 'all', label: `전체(${countOf('all')})` },
    ...REPORT_STATUSES.map((item) => ({
      value: item,
      label: `${REPORT_STATUS_LABEL[item]}(${countOf(item)})`,
    })),
  ];
  const reasonItems = [
    { value: 'all', label: '전체' },
    ...REPORT_REASONS.map((item) => ({ value: item, label: REPORT_REASON_LABEL[item] })),
  ];
  const reports = allReports.filter(
    (report) =>
      (status === 'all' || report.status === status) &&
      (reason === 'all' || report.reason === reason),
  );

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
              onValueChange={(value) => setStatus(value ?? 'all')}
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
              onValueChange={(value) => setReason(value ?? 'all')}
              className="w-40"
            />
          </div>
        </div>
        {/* 필터 결과 건수는 바뀔 때 읽힘. 0건 문구는 기능명세 9.2.5 예외(전체 0건은 보존 기간이 지나 파기된 경우) */}
        <p
          role="status"
          className={
            reports.length === 0 ? 'typography-body-3-regular text-text-quaternary' : 'sr-only'
          }
        >
          {allReports.length === 0
            ? '받은 신고가 없어요.'
            : reports.length === 0
              ? '조건에 맞는 신고가 없어요.'
              : `신고 ${reports.length}건`}
        </p>
        <ul aria-label="신고 목록" className="gap-s4 flex flex-col">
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
                    {report.reporterBunch} (신고자: {report.reporterNickname})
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
      </div>
    </div>
  );
}
