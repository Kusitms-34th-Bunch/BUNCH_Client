import { ColorBadge } from '@app/design-system';
import { Dropdown } from '@app/design-system/admin';
import { useId, useState } from 'react';
import { formatDateTime, formatDateTimeParts } from '../../lib/format';
import { memberIdLine } from '../../lib/memberText';
import {
  MEMBER_STATUS_COLOR,
  MEMBER_STATUS_LABEL,
  REPORT_REASON_LABEL,
  REPORT_REASONS,
  REPORT_STATUS_COLOR,
  REPORT_STATUS_LABEL,
  REPORT_STATUSES,
  ROLE_LABEL,
  TARGET_LABEL,
  type MemberDetail,
} from '../../model';

const Bar = () => (
  <span aria-hidden="true" className="typography-body-1-regular text-text-quinary">
    |
  </span>
);

export type MemberReportsViewProps = { member: MemberDetail };

/** 회원 신고 내역(기능명세 9.2.7): 회원 정보 · 처리 상태·신고 사유 필터 · 신고 카드 목록(최신순) */
export function MemberReportsView({ member }: MemberReportsViewProps) {
  const id = useId();
  const [status, setStatus] = useState('all');
  const [reason, setReason] = useState('all');

  const countOf = (value: string) =>
    value === 'all'
      ? member.reports.length
      : member.reports.filter((report) => report.status === value).length;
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
  const reports = member.reports.filter(
    (report) =>
      (status === 'all' || report.status === status) &&
      (reason === 'all' || report.reason === reason),
  );
  const bunchText = member.bunches
    .map((bunch) => `${bunch.name}(${ROLE_LABEL[bunch.role]})`)
    .join(', ');

  return (
    <div className="gap-s13 flex flex-col">
      <div className="bg-surface-secondary rounded-r5 px-padding-p8 py-padding-p5 gap-s3 flex flex-col">
        <p className="gap-s3 flex items-start">
          <span className="typography-heading-1-semibold text-text-primary">{member.nickname}</span>
          <ColorBadge variant="weak" color={MEMBER_STATUS_COLOR[member.memberStatus]}>
            {MEMBER_STATUS_LABEL[member.memberStatus]}
          </ColorBadge>
        </p>
        <p className="typography-body-4-regular text-text-tertiary">
          {memberIdLine(member)}
          {bunchText ? ` ・ ${bunchText}` : null}
        </p>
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
        {/* 필터 결과 건수는 바뀔 때 읽힘. 0건 문구는 디자인·명세가 없어 임시 */}
        <p
          role="status"
          className={
            reports.length === 0 ? 'typography-body-3-regular text-text-quaternary' : 'sr-only'
          }
        >
          {reports.length === 0 ? '해당하는 신고가 없어요.' : `신고 ${reports.length}건`}
        </p>
        <ul aria-label="신고 목록" className="gap-s4 flex flex-col">
          {reports.map((report) => (
            <li
              key={report.id}
              className="border-border-secondary rounded-r5 px-padding-p8 py-padding-p5 gap-s1 flex flex-col border"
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
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
