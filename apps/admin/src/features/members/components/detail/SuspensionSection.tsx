import { Button, LineAlertSmallIcon } from '@app/design-system';
import { Dropdown } from '@app/design-system/admin';
import { useId } from 'react';
import { suspensionEndDate } from '@/lib/date';
import { formatFullDate } from '../../lib/format';
import {
  MEMO_MAX_LENGTH,
  REPORT_REASON_LABEL,
  REPORT_REASONS,
  type ReportReason,
  type SuspensionPeriod,
} from '../../model';
import { MemoField } from './MemoField';

export type SuspensionDraft = {
  period: SuspensionPeriod | null;
  reason: ReportReason | null;
  memo: string;
};

const PERIODS: { value: SuspensionPeriod; label: string; width: string }[] = [
  { value: 7, label: '7일', width: 'w-52' },
  { value: 30, label: '30일', width: 'w-52' },
  { value: 'permanent', label: '영구', width: 'w-40' },
];
const REASON_ITEMS = REPORT_REASONS.map((reason) => ({
  value: reason,
  label: REPORT_REASON_LABEL[reason],
}));

const periodText = (period: SuspensionPeriod) => {
  if (period === 'permanent') return '영구 정지';
  const start = new Date();
  return `${formatFullDate(start)} - ${formatFullDate(suspensionEndDate(start, period))} 23:59까지`;
};

export type SuspensionSectionProps = {
  draft: SuspensionDraft;
  onChange: (_draft: SuspensionDraft) => void;
};

/** 이용 정지 설정(기능명세 9.2.8): 정지 기간 · 정지 사유 · 내부 메모 · 안내 */
export function SuspensionSection({ draft, onChange }: SuspensionSectionProps) {
  const id = useId();
  const titleId = `${id}-title`;
  const reasonId = `${id}-reason`;
  const periodId = `${id}-period`;
  return (
    <section aria-labelledby={titleId} className="gap-s8 flex flex-col">
      <h3 id={titleId} className="typography-heading-2-semibold text-text-primary">
        이용 정지
      </h3>
      <div className="gap-s7 flex flex-col">
        <fieldset className="gap-s4 flex flex-col">
          <legend className="typography-body-3-semibold text-text-primary mb-s4">정지 기간</legend>
          <div className="gap-s2 flex flex-col">
            <div className="gap-s4 flex">
              {PERIODS.map((item) => (
                <Button
                  key={item.label}
                  type="button"
                  variant="tertiary"
                  size="md"
                  aria-pressed={draft.period === item.value}
                  // 고른 기간이 어디까지인지 버튼과 함께 읽힘
                  aria-describedby={draft.period === item.value ? periodId : undefined}
                  onClick={() => onChange({ ...draft, period: item.value })}
                  // Figma Pressed: 흰 바탕 위 overlay-hover 덮개
                  className={`${item.width} text-text-secondary aria-pressed:before:opacity-100`}
                >
                  {item.label}
                </Button>
              ))}
            </div>
            {draft.period !== null ? (
              <p id={periodId} className="typography-body-2-medium text-text-secondary">
                {periodText(draft.period)}
              </p>
            ) : null}
          </div>
        </fieldset>
        <div className="gap-s4 flex flex-col">
          <span id={reasonId} className="typography-body-3-semibold text-text-primary">
            정지 사유 (회원에게 보여요)
          </span>
          <Dropdown
            aria-labelledby={reasonId}
            items={REASON_ITEMS}
            value={draft.reason}
            placeholder="사유 선택"
            onValueChange={(value) => {
              const reason = REPORT_REASONS.find((item) => item === value) ?? null;
              onChange({ ...draft, reason });
            }}
            className="w-46.5"
          />
        </div>
        <div className="gap-s3 flex flex-col">
          <MemoField
            label="내부 메모 (회원에게 안 보여요)"
            value={draft.memo}
            onChange={(memo) => onChange({ ...draft, memo })}
            maxLength={MEMO_MAX_LENGTH}
            placeholder="메모할 내용을 입력해 주세요."
          />
          <p className="bg-surface-secondary rounded-r5 px-padding-p8 py-padding-p5 gap-s5 typography-caption-1-regular text-text-tertiary flex items-center">
            <LineAlertSmallIcon aria-hidden="true" className="text-icon-tertiary shrink-0" />
            이용 정지 중에는 앱 진입 시 정지 안내 화면이 표시돼요.
          </p>
        </div>
      </div>
    </section>
  );
}
