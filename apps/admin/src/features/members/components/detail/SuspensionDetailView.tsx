import {
  ColorBadge,
  LineChevronRightSmallIcon,
  ProfileImage,
  TextButton,
} from '@app/design-system';
import { useId, type ReactNode } from 'react';
import defaultProfile from '@/assets/images/profile/default-profile.svg';
import type { SuspensionDetailModel } from '../../lib/detailModel';
import { formatDateTime } from '../../lib/format';
import { REPORT_REASON_LABEL, TARGET_LABEL } from '../../model';

const Divider = () => (
  <span aria-hidden="true" className="bg-border-secondary h-2.5 w-px shrink-0" />
);

const InfoRow = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="gap-s12 flex items-start">
    <dt className="typography-body-2-regular text-text-tertiary w-17.75 shrink-0">{label}</dt>
    <dd className="typography-body-1-medium text-text-secondary min-w-0">{children}</dd>
  </div>
);

/** 「7건 | 조치 4건 기각 2건 중복 1건 자진 삭제 1회」, 0건·0회인 항목은 숨김(기능명세 9.2.4) */
const ReportCountText = ({ model }: { model: SuspensionDetailModel }) => {
  const count = (status: 'actioned' | 'dismissed') =>
    model.reports.filter((report) => report.status === status).length;
  const parts = [
    { label: '조치', value: count('actioned'), unit: '건' },
    { label: '기각', value: count('dismissed'), unit: '건' },
    { label: '중복', value: model.duplicateCount, unit: '건' },
    { label: '자진 삭제', value: model.selfDeletedCount, unit: '회' },
  ].filter((part) => part.value > 0);
  return (
    <span className="gap-s3 flex flex-wrap items-center">
      <span>{model.reports.length}건</span>
      {parts.length > 0 ? (
        <>
          <Divider />
          <span className="gap-s4 flex flex-wrap">
            {parts.map((part) => (
              <span key={part.label}>
                {part.label} {part.value}
                {part.unit}
              </span>
            ))}
          </span>
        </>
      ) : null}
    </span>
  );
};

export type SuspensionDetailViewProps = {
  model: SuspensionDetailModel;
  onShowReports: () => void;
};

/** 회원·번치 상세 내용(화면설계서 6-2·6-5·6-7): 기본 정보 · 신고 내역 요약 · 처리 이력 */
export function SuspensionDetailView({ model, onShowReports }: SuspensionDetailViewProps) {
  const id = useId();
  const latest = model.reports[0];
  const [statusFirst, statusSecond] = model.statusLines;
  return (
    <div className="gap-s13 flex flex-col">
      <section aria-label="기본 정보" className="gap-s4 flex flex-col">
        <div className="gap-s5 flex items-center">
          <ProfileImage
            size="M"
            src={model.profileImageUrl ?? defaultProfile}
            className="border-border-tertiary border"
          />
          <div className="flex min-w-0 flex-col gap-0.75">
            <p className="gap-s3 flex items-center">
              <span className="typography-heading-1-semibold text-text-primary truncate">
                {model.title}
              </span>
              <ColorBadge variant="weak" color={model.badge.color}>
                {model.badge.label}
              </ColorBadge>
            </p>
            <p className="typography-body-4-regular text-text-quaternary">{model.idLine}</p>
          </div>
        </div>
        <dl className="border-border-secondary rounded-r4 px-padding-p6 py-padding-p7 gap-s5 flex flex-col border">
          <InfoRow label={model.statusLabel}>
            <span className="block">{statusFirst}</span>
            <span className="block">{statusSecond}</span>
          </InfoRow>
          <InfoRow label={model.reportCountLabel}>
            <ReportCountText model={model} />
          </InfoRow>
          <InfoRow label={model.affiliationLabel}>
            {model.affiliation.length === 0 ? (
              '-'
            ) : (
              <span className="gap-x-s4 flex flex-wrap">
                {model.affiliation.map((item) => (
                  <span key={item.text} className="gap-s1 flex items-center">
                    {item.text}
                    {item.note ? (
                      <span className="typography-body-3-semibold text-text-tertiary">
                        ({item.note})
                      </span>
                    ) : null}
                  </span>
                ))}
              </span>
            )}
          </InfoRow>
        </dl>
      </section>

      <section aria-labelledby={`${id}-reports`} className="gap-s3 flex flex-col">
        <div className="flex items-center justify-between">
          <h3
            id={`${id}-reports`}
            className="typography-heading-2-semibold text-text-primary gap-s3 flex"
          >
            {model.reportsTitle} <span>{model.reports.length}건</span>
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
                  <Divider />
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
        ) : (
          // 보존 기간이 지나 파기됨(기능명세 9.2.4 예외)
          <p className="typography-body-3-regular text-text-quaternary">받은 신고가 없어요.</p>
        )}
      </section>

      <section aria-labelledby={`${id}-history`} className="gap-s3 flex flex-col">
        <h3 id={`${id}-history`} className="typography-heading-2-semibold text-text-primary">
          처리 이력
        </h3>
        {model.history.length === 0 ? (
          <p className="typography-body-3-regular text-text-quaternary">처리 이력이 없어요.</p>
        ) : (
          <ul className="gap-s3 flex flex-col">
            {model.history.map((item, index) => (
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
