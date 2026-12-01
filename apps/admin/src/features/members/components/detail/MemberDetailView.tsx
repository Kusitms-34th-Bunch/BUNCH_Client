import type { ReactNode } from 'react';
import {
  ColorBadge,
  LineChevronRightSmallIcon,
  ProfileImage,
  TextButton,
} from '@app/design-system';
import defaultProfile from '@/assets/images/profile/default-profile.svg';
import { formatDateTime, formatFullDate } from '../../lib/format';
import { memberIdLine } from '../../lib/memberText';
import {
  MEMBER_STATUS_COLOR,
  MEMBER_STATUS_LABEL,
  REPORT_REASON_LABEL,
  REPORT_STATUS_LABEL,
  REPORT_STATUSES,
  ROLE_LABEL,
  TARGET_LABEL,
  type MemberDetail,
} from '../../model';

const Divider = () => (
  <span aria-hidden="true" className="bg-border-secondary h-2.5 w-px shrink-0" />
);

const InfoRow = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="gap-s12 flex items-start">
    <dt className="typography-body-2-regular text-text-tertiary w-17.75 shrink-0">{label}</dt>
    <dd className="typography-body-1-medium text-text-secondary min-w-0">{children}</dd>
  </div>
);

const joinStatusText = (member: MemberDetail) => {
  const { suspension } = member;
  if (suspension) {
    const period =
      suspension.endAt === null
        ? '영구'
        : `${formatFullDate(new Date(suspension.startAt))} - ${formatFullDate(new Date(suspension.endAt))} (${suspension.days}일)`;
    return (
      <>
        <span className="block">정지・{period}</span>
        <span className="typography-body-3-regular text-text-tertiary block">
          사유 | {REPORT_REASON_LABEL[suspension.reason]}
        </span>
      </>
    );
  }
  const label = MEMBER_STATUS_LABEL[member.memberStatus];
  return `${label}・이용 정지 이력 ${member.hasSuspensionHistory ? '있음' : '없음'}`;
};

const ReportCountText = ({ member }: { member: MemberDetail }) => {
  // 처리 상태별 건수는 0건인 상태를 빼고, 중복이 있으면 덧붙임(9.2.5 로직 2·5)
  const byStatus = REPORT_STATUSES.map((status) => ({
    status,
    count: member.reports.filter((report) => report.status === status).length,
  })).filter((item) => item.count > 0);
  return (
    <span className="gap-s3 flex flex-wrap items-center">
      <span>{member.reports.length}건</span>
      <span aria-hidden="true" className="text-text-quinary">
        |
      </span>
      <span className="gap-s4 flex flex-wrap">
        {byStatus.map((item) => (
          <span key={item.status}>
            {REPORT_STATUS_LABEL[item.status]} {item.count}건
          </span>
        ))}
        {member.duplicateCount > 0 ? <span>(중복 {member.duplicateCount}건)</span> : null}
      </span>
    </span>
  );
};

export type MemberDetailViewProps = {
  member: MemberDetail;
  onShowReports: () => void;
  /** 이용 정지 설정 영역(조치 탭 상세·탈퇴 회원에는 없음) */
  suspension?: ReactNode;
};

/** 회원 상세 내용(기능명세 9.2.5·9.2.6·9.2.9): 기본 정보 · 신고 내역 요약 · (이용 정지) · 처리 이력 */
export function MemberDetailView({ member, onShowReports, suspension }: MemberDetailViewProps) {
  const latest = member.reports[0];
  return (
    <div className="gap-s13 flex flex-col">
      <section aria-label="회원 기본 정보" className="gap-s4 flex flex-col">
        <div className="gap-s5 flex items-center">
          <ProfileImage
            size="M"
            src={member.profileImageUrl ?? defaultProfile}
            className="border-border-tertiary border"
          />
          <div className="flex min-w-0 flex-col gap-0.75">
            <p className="gap-s3 flex items-center">
              <span className="typography-heading-1-semibold text-text-primary truncate">
                {member.nickname}
              </span>
              <ColorBadge variant="weak" color={MEMBER_STATUS_COLOR[member.memberStatus]}>
                {MEMBER_STATUS_LABEL[member.memberStatus]}
              </ColorBadge>
            </p>
            <p className="typography-body-4-regular text-text-quaternary">{memberIdLine(member)}</p>
          </div>
        </div>
        <dl className="border-border-secondary rounded-r4 px-padding-p6 py-padding-p7 gap-s5 flex flex-col border">
          <InfoRow label="가입상태">{joinStatusText(member)}</InfoRow>
          <InfoRow label="받은 신고 수">
            <ReportCountText member={member} />
          </InfoRow>
          <InfoRow label="소속 번치">
            {member.bunches.length === 0 ? (
              '-'
            ) : (
              <span className="gap-x-s4 flex flex-wrap">
                {member.bunches.map((bunch) => (
                  <span key={bunch.name} className="gap-s1 flex items-center">
                    {bunch.name}
                    <span className="typography-body-3-semibold text-text-tertiary">
                      ({ROLE_LABEL[bunch.role]})
                    </span>
                  </span>
                ))}
              </span>
            )}
          </InfoRow>
        </dl>
      </section>

      <section aria-labelledby="member-reports-title" className="gap-s3 flex flex-col">
        <div className="flex items-center justify-between">
          <h3
            id="member-reports-title"
            className="typography-heading-2-semibold text-text-primary gap-s3 flex"
          >
            신고 내역 <span>{member.reports.length}건</span>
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
                  신고자: {latest.reporterNickname}
                </span>
              </p>
              <p className="gap-s4 typography-body-3-regular flex min-w-0 items-center">
                <span className="gap-s2 text-text-tertiary flex shrink-0 items-center">
                  {REPORT_REASON_LABEL[latest.reason]}
                  <Divider />
                  {TARGET_LABEL[latest.target]}
                </span>
                <span className="text-text-secondary truncate">{latest.content}</span>
                {latest.contentDeleted ? (
                  <ColorBadge variant="weak" color="gray" className="shrink-0">
                    삭제됨
                  </ColorBadge>
                ) : null}
              </p>
            </div>
          </div>
        ) : null}
      </section>

      {suspension}

      <section aria-labelledby="member-history-title" className="gap-s3 flex flex-col">
        <h3 id="member-history-title" className="typography-heading-2-semibold text-text-primary">
          처리 이력
        </h3>
        {member.history.length === 0 ? (
          <p className="typography-body-3-regular text-text-quaternary">처리 이력이 없어요.</p>
        ) : (
          <ul className="gap-s3 flex flex-col">
            {member.history.map((item, index) => (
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
