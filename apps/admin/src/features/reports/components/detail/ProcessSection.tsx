import { Button, DescriptionRadioCard } from '@app/design-system';
import { useId } from 'react';
import type { ReportDetail } from '@/api/reports/types';
import type { SuspensionPeriod } from '@/api/types';
import { MemoField } from '@/components/common/MemoField';
import { MEMO_MAX_LENGTH, type ProcessDraft } from '../../lib/processDraft';
import { processOptions, processTitle } from '../../lib/reportText';

const PERIODS: { value: SuspensionPeriod; label: string }[] = [
  { value: 7, label: '7일' },
  { value: 30, label: '30일' },
  { value: 'permanent', label: '영구정지' },
];

export type ProcessSectionProps = {
  detail: ReportDetail;
  draft: ProcessDraft;
  onChange: (_draft: ProcessDraft) => void;
};

/**
 * 신고 처리 영역(기능명세 9.3.5·9.3.9·9.3.12): 처리 방법 Radio Card(하나만) · 이용 정지면 그 카드 아래 정지기간 · 내부 메모
 * 처음에는 아무것도 고르지 않은 상태
 */
export function ProcessSection({ detail, draft, onChange }: ProcessSectionProps) {
  const id = useId();
  const options = processOptions(detail, draft.period);
  return (
    <section aria-labelledby={`${id}-title`} className="gap-s8 flex flex-col">
      <h3 id={`${id}-title`} className="typography-heading-2-semibold text-text-primary">
        {processTitle(detail)}
      </h3>
      <div className="gap-s7 flex flex-col">
        <fieldset className="gap-s4 flex flex-col">
          <legend className="sr-only">처리 방법</legend>
          {options.map((option) => (
            <div key={option.action} className="gap-s4 flex flex-col">
              <DescriptionRadioCard
                id={`${id}-${option.action}`}
                name={`${id}-action`}
                value={option.action}
                title={option.title}
                description={option.description}
                checked={draft.action === option.action}
                onChange={() => onChange({ ...draft, action: option.action })}
              />
              {option.action === 'suspend' && draft.action === 'suspend' ? (
                // 고른 이용 정지 카드 바로 아래 정지기간(Figma Solid Button - Tertiary/S, 고른 버튼은 Pressed)
                <div role="group" aria-labelledby={`${id}-period`} className="gap-s2 flex flex-col">
                  <span
                    id={`${id}-period`}
                    className="typography-caption-1-medium text-text-tertiary"
                  >
                    정지기간
                  </span>
                  <div className="gap-s3 flex">
                    {PERIODS.map((period) => (
                      <Button
                        key={period.label}
                        type="button"
                        variant="tertiary"
                        size="sm"
                        aria-pressed={draft.period === period.value}
                        onClick={() => onChange({ ...draft, period: period.value })}
                        // Figma Pressed: 흰 바탕 위 overlay-hover 덮개
                        className="text-text-secondary aria-pressed:before:opacity-100"
                      >
                        {period.label}
                      </Button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ))}
        </fieldset>
        <MemoField
          label="내부 메모 (회원에게 안 보여요)"
          value={draft.memo}
          onChange={(memo) => onChange({ ...draft, memo })}
          maxLength={MEMO_MAX_LENGTH}
          placeholder="메모할 내용을 입력해주세요."
        />
      </div>
    </section>
  );
}
