import { LineChevronRightSmallIcon, TextButton } from '@app/design-system';
import { useId, type ReactNode, type Ref } from 'react';
import type { ReportDetail } from '@/api/reports';
import { formatDateTime } from '@/lib/format';
import { REPORT_REASON_LABEL } from '@/lib/reportLabels';
import { AccumulationSection, SUSPENSION_THRESHOLD } from './AccumulationSection';
import { ReportTargetSection } from './ReportTargetSection';

const Divider = () => (
  <span aria-hidden="true" className="bg-border-secondary h-2.5 w-px shrink-0" />
);

/**
 * 누적 신고 영역: 기준 이상이고 정지 중이 아니며 자동 조치(작성자 삭제·탈퇴)가 아닐 때만(9.3.15·9.3.16 예외)
 * 처리 판단을 돕는 영역이라 접수·검토 중일 때만(처리한 뒤에는 숨김)
 */
const accumulationOf = (detail: ReportDetail) => {
  if (
    detail.target === 'bunch' ||
    detail.autoClosed !== null ||
    detail.accumulation === null ||
    (detail.status !== 'received' && detail.status !== 'reviewing')
  ) {
    return null;
  }
  const suspended = detail.target === 'bundle' ? detail.bunch.suspended : detail.author.suspended;
  if (suspended || detail.accumulation.count < SUSPENSION_THRESHOLD) return null;
  return detail.accumulation;
};

export type ReportDetailViewProps = {
  detail: ReportDetail;
  onShowReports: () => void;
  /** 신고 처리 영역(처리할 수 있을 때만) */
  process?: ReactNode;
  /** 처리 뒤 처리 영역이 사라지면 초점을 옮길 「처리 이력」 제목 */
  historyTitleRef?: Ref<HTMLHeadingElement> | undefined;
};

/** 신고 상세 내용(기능명세 9.3.4·9.3.8·9.3.11): 신고 대상 · 누적 신고 · 신고 내역 요약 · (신고 처리) · 처리 이력 */
export function ReportDetailView({
  detail,
  onShowReports,
  process,
  historyTitleRef,
}: ReportDetailViewProps) {
  const id = useId();
  const latest = detail.reports[0];
  const accumulation = accumulationOf(detail);
  return (
    <div className="gap-s13 flex flex-col">
      <ReportTargetSection detail={detail} titleId={`${id}-target`} />

      {accumulation && detail.target === 'bundle' ? (
        <AccumulationSection
          kind="bunch"
          accumulation={accumulation}
          contentWord="번들"
          moreBunchId={detail.bunch.id}
        />
      ) : null}
      {accumulation && (detail.target === 'comment' || detail.target === 'reply') ? (
        <AccumulationSection
          kind="author"
          accumulation={accumulation}
          author={{
            nickname: detail.reported.authorNickname ?? '탈퇴한 회원',
            id: detail.reported.authorId,
          }}
          contentWord={detail.target === 'reply' ? '답글' : '댓글'}
        />
      ) : null}

      <section aria-labelledby={`${id}-reports`} className="gap-s3 flex flex-col">
        <div className="flex items-center justify-between">
          <h3
            id={`${id}-reports`}
            className="typography-heading-2-semibold text-text-primary gap-s3 flex"
          >
            신고 내역 <span>{detail.reports.length}건</span>
          </h3>
          <TextButton size="sm" rightIcon={<LineChevronRightSmallIcon />} onClick={onShowReports}>
            신고 목록 보기
          </TextButton>
        </div>
        {latest ? (
          <div className="bg-surface-secondary rounded-r4 px-padding-p6 py-padding-p7 gap-s6 flex flex-col">
            <div className="typography-body-3-regular text-text-tertiary flex items-center justify-between">
              <span className="typography-body-3-semibold">최근 신고</span>
              <span>{formatDateTime(latest.reportedAt)}</span>
            </div>
            <div className="gap-s1 flex flex-col">
              <p className="gap-s4 flex items-center">
                <span className="typography-body-2-semibold text-text-primary">
                  {latest.reporterBunch}
                </span>
                <span className="typography-body-4-semi-bold text-text-tertiary">
                  신고자: {latest.reporterNickname ?? '탈퇴한 회원'}
                </span>
              </p>
              <p className="gap-s4 typography-body-3-regular flex min-w-0 items-center">
                <span className="gap-s2 text-text-tertiary flex shrink-0 items-center">
                  {REPORT_REASON_LABEL[latest.reason]}
                  <Divider />
                </span>
                <span className="text-text-secondary truncate">“{latest.detail}”</span>
              </p>
            </div>
          </div>
        ) : null}
      </section>

      {process}

      <section aria-labelledby={`${id}-history`} className="gap-s3 flex flex-col">
        <h3
          id={`${id}-history`}
          ref={historyTitleRef}
          tabIndex={-1}
          className="typography-heading-2-semibold text-text-primary outline-none"
        >
          처리 이력
        </h3>
        {detail.history.length === 0 ? (
          <p className="typography-body-3-regular text-text-quaternary">처리 이력이 없어요.</p>
        ) : (
          <ul className="gap-s3 flex flex-col">
            {detail.history.map((item, index) => (
              <li key={`${item.at}-${index}`} className="gap-s8 typography-body-3-regular flex">
                <span className="text-text-tertiary shrink-0">{formatDateTime(item.at)}</span>
                <span className="gap-s4 text-text-secondary flex items-center">
                  {item.type}
                  <Divider />
                  {item.detail}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
