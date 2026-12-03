import { Dropdown } from '@app/design-system/admin';
import { useState } from 'react';
import type { ReportDetail } from '@/api/reports/types';
import { formatDateTime, formatFullDate } from '@/lib/format';
import { REPORT_REASON_LABEL } from '@/lib/reportLabels';
import { withdrawnAuthor } from '../../lib/reportText';
import { REPORT_REASONS } from '../../model';

const Bar = () => (
  <span aria-hidden="true" className="typography-body-1-regular text-text-quinary">
    |
  </span>
);
const Dot = () => (
  <span aria-hidden="true" className="text-text-quaternary">
    ・
  </span>
);
const Strong = ({ children }: { children: string | number }) => (
  <b className="typography-body-4-semi-bold">{children}</b>
);

const REASON_ITEMS = [
  { value: 'all', label: '전체' },
  ...REPORT_REASONS.map((value) => ({ value, label: REPORT_REASON_LABEL[value] })),
];

/** 맨 위 신고 대상 정보(기능명세 9.3.6·9.3.10·9.3.13 상세 동작 2, Figma 신고내역 프레임) */
function Summary({ detail }: { detail: ReportDetail }) {
  if (detail.target === 'bundle') {
    return (
      <>
        <p className="typography-heading-1-semibold text-text-primary">{detail.bundle.title}</p>
        <p className="gap-s3 typography-body-4-regular text-text-tertiary flex flex-wrap items-center">
          <Strong>{detail.bunch.name}</Strong>
          <Dot />
          <span>
            <Strong>{formatFullDate(new Date(detail.bundle.publishedAt))}</Strong> 발행
          </span>
          <Dot />
          <span>
            참여 멤버 <Strong>{detail.bundle.members.join(', ')}</Strong>
          </span>
        </p>
      </>
    );
  }
  if (detail.target === 'bunch') {
    const { bunch } = detail;
    return (
      <>
        <p className="typography-heading-1-semibold text-text-primary">{bunch.name}</p>
        <p className="gap-s3 typography-body-4-regular text-text-tertiary flex flex-wrap items-center">
          <Strong>{bunch.visibility === 'public' ? '공개' : '비공개'}</Strong>
          <Dot />
          <span>
            멤버 <Strong>{bunch.memberCount}</Strong> 번들 <Strong>{bunch.bundleCount}</Strong>{' '}
            팔로워 <Strong>{bunch.followerCount}</Strong>
          </span>
          <Dot />
          <span>
            관리자 <Strong>{bunch.adminNickname}</Strong>
          </span>
        </p>
      </>
    );
  }
  const { reported } = detail;
  // 탈퇴한 작성자는 「탈퇴한 회원 + 회원 ID」(기능명세 9.3.3 로직 5·9.3.8 예외, 상세 화면과 같음)
  const name = reported.authorNickname ?? withdrawnAuthor(reported.authorId);
  return (
    <>
      <p className="typography-heading-1-semibold text-text-primary">
        {name}의 {detail.target === 'reply' ? '답글' : '댓글'}
      </p>
      <p className="gap-s3 typography-body-4-regular text-text-tertiary flex min-w-0 flex-wrap items-center">
        <Strong>{reported.bunchName}</Strong>
        <Dot />
        <span>
          <Strong>{formatDateTime(reported.writtenAt)}</Strong> 등록
        </span>
        <Dot />
        <span className="typography-body-4-semi-bold truncate">“{reported.content}”</span>
      </p>
    </>
  );
}

export type ReportEntriesViewProps = { detail: ReportDetail };

/** 신고 내역(기능명세 9.3.6·9.3.10·9.3.13): 대상 요약 · 신고 사유 필터 · 신고 카드 목록(최신순) */
export function ReportEntriesView({ detail }: ReportEntriesViewProps) {
  const [reason, setReason] = useState('all');
  const entries = detail.reports.filter((entry) => reason === 'all' || entry.reason === reason);
  return (
    <div className="gap-s13 flex flex-col">
      <div className="bg-surface-secondary rounded-r5 px-padding-p8 py-padding-p5 gap-s3 flex flex-col">
        <Summary detail={detail} />
      </div>
      <div className="gap-s6 flex flex-col">
        <Dropdown
          aria-label="신고 사유"
          size="sm"
          items={REASON_ITEMS}
          value={reason}
          onValueChange={(value) => setReason(value ?? 'all')}
          className="w-40"
        />
        {/* 필터 결과 건수는 바뀔 때 읽힘. 0건 문구는 기능명세 9.3.6 예외 */}
        <p
          role="status"
          className={
            entries.length === 0 ? 'typography-body-3-regular text-text-quaternary' : 'sr-only'
          }
        >
          {entries.length === 0
            ? '선택한 사유로 접수된 신고가 없어요.'
            : `신고 ${entries.length}건`}
        </p>
        <ul aria-label="신고 목록" className="gap-s4 flex flex-col">
          {entries.map((entry) => (
            <li
              key={entry.id}
              className="border-border-secondary rounded-r5 px-padding-p8 py-padding-p5 gap-s1 flex flex-col border"
            >
              {entry.detail ? (
                <p className="typography-body-1-medium text-text-secondary">“{entry.detail}”</p>
              ) : null}
              <p className="gap-s3 typography-body-4-regular text-text-tertiary flex flex-wrap items-center">
                {REPORT_REASON_LABEL[entry.reason]}
                <Bar />
                {entry.reporterBunch} (신고자: {entry.reporterNickname ?? '탈퇴한 회원'})
                <Bar />
                {formatDateTime(entry.reportedAt)}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
