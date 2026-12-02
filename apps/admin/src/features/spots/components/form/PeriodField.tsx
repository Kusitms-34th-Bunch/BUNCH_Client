import { Button } from '@app/design-system';
import { DATE_PICKER_SPACE_MOTION_MS, DatePickerField } from '@app/design-system/admin';
import { useEffect, useId, useRef, useState } from 'react';
import { formatFieldDate, QUICK_WEEKS, quickPeriod, startOfDay } from '../../lib/spotForm';
import { RequiredMark } from './FormSection';

// 기능명세 9.4.9 문구
const text = {
  label: '노출 기간',
  startPlaceholder: '시작일을 선택해 주세요.',
  endPlaceholder: '종료일을 선택해 주세요.',
  hint: '시작일은 오늘부터 선택 가능하며, 빠른 선택 시 오늘 기준으로 종료일이 자동 입력돼요.',
  // 낭독용(화면에 보이지 않음)
  start: '노출 시작일',
  end: '노출 종료일',
  quick: '빠른 선택',
} as const;

const formatStart = formatFieldDate('00:00');
const formatEnd = formatFieldDate('23:59');

type Period = { start: Date | null; end: Date | null };

type PeriodFieldProps = Period & {
  onChange: (_period: Period) => void;
  /** 노출 중인 스팟 수정: 시작일을 바꿀 수 없음(기능명세 9.4.13 상세 동작 3) */
  startLocked?: boolean | undefined;
  /** 오늘(테스트에서 고정) */
  today: Date;
};

/**
 * 노출 기간(기능명세 9.4.9): 시작·종료 달력과 빠른 선택 1주·2주·4주
 * 시작일은 오늘부터, 종료일은 시작일(지난 시작일이면 오늘)부터 고를 수 있음. 날짜를 직접 바꾸면 빠른 선택 눌림을 풂
 */
export function PeriodField({ start, end, onChange, startLocked, today }: PeriodFieldProps) {
  const id = useId();
  const [pressedWeeks, setPressedWeeks] = useState<number | null>(null);
  // 달력을 열면 맨 아래로 화면을 옮김(2026-12-02 사용자 결정). 노출 기간이 마지막 묶음이라 달력·빠른 선택·하단 버튼이 함께 보임
  // 달력 자리가 다 늘어난 뒤 옮기고(높이를 잰 다음 프레임부터 늘어나 여유를 더함), 동작 줄이기면 모션 없이. 예약은 하나만 두고 화면을 떠나면 지움
  const scrollTimerRef = useRef(0);
  useEffect(() => () => window.clearTimeout(scrollTimerRef.current), []);
  const scrollToBottomOnOpen = (open: boolean) => {
    window.clearTimeout(scrollTimerRef.current);
    if (!open) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    scrollTimerRef.current = window.setTimeout(
      () =>
        window.scrollTo({
          top: document.documentElement.scrollHeight,
          behavior: reduce ? 'auto' : 'smooth',
        }),
      reduce ? 50 : DATE_PICKER_SPACE_MOTION_MS + 150,
    );
  };
  const firstDay = startOfDay(today);
  // 시작일이 지난 노출 중 스팟을 고칠 때도 이미 지난 날로 끝내지 않게 오늘부터
  const endMin = start && start > firstDay ? start : firstDay;

  return (
    <div className="gap-s5 flex flex-col">
      <div role="group" aria-labelledby={`${id}-label`} className="gap-s2 flex flex-col">
        <p id={`${id}-label`} className="gap-s2 flex items-center">
          <span className="typography-body-3-semibold text-text-secondary">{text.label}</span>
          <RequiredMark />
        </p>
        {/* 열린 달력은 아래 빠른 선택을 밀어냄(Figma 날짜 선택 예시 8273:148938). 달력 자리를 입력칸 묶음 안에 둠 */}
        <div className="gap-s2 flex items-start">
          <div className="flex w-93.75 shrink-0 flex-col">
            <DatePickerField
              aria-label={text.start}
              aria-required
              calendarLabel={`${text.start} 달력`}
              value={start}
              onValueChange={(next) => {
                setPressedWeeks(null);
                // 시작일을 종료일 뒤로 옮기면 종료일을 비움(종료일은 시작일부터)
                onChange({ start: next, end: next && end && end < next ? null : end });
              }}
              formatValue={formatStart}
              placeholder={text.startPlaceholder}
              minDate={firstDay}
              disabled={startLocked}
              reserveSpace
              onOpenChange={scrollToBottomOnOpen}
            />
          </div>
          <span
            aria-hidden="true"
            className="typography-title-1-semi-bold text-text-tertiary flex h-11.75 w-2.5 items-center justify-center"
          >
            -
          </span>
          <div className="flex w-93.75 shrink-0 flex-col">
            <DatePickerField
              aria-label={text.end}
              aria-required
              calendarLabel={`${text.end} 달력`}
              value={end}
              onValueChange={(next) => {
                setPressedWeeks(null);
                onChange({ start, end: next });
              }}
              formatValue={formatEnd}
              placeholder={text.endPlaceholder}
              minDate={endMin}
              reserveSpace
              onOpenChange={scrollToBottomOnOpen}
            />
          </div>
        </div>
      </div>
      <div className="gap-s2 flex flex-col">
        {/* 시작일을 바꿀 수 없으면 오늘부터 다시 정하는 빠른 선택도 막음 */}
        <div role="group" aria-label={text.quick} className="gap-s3 flex">
          {QUICK_WEEKS.map((weeks) => (
            <Button
              key={weeks}
              variant="tertiary"
              size="sm"
              aria-pressed={pressedWeeks === weeks}
              disabled={startLocked}
              onClick={() => {
                setPressedWeeks(weeks);
                onChange(quickPeriod(weeks, today));
              }}
              // 눌림(Pressed)은 Figma처럼 흰 바탕 위 overlay-hover
              // 글자색은 Figma text-secondary
              className="text-text-secondary aria-pressed:before:opacity-100"
            >
              {weeks}주
            </Button>
          ))}
        </div>
        <p className="typography-body-4-regular text-text-tertiary">{text.hint}</p>
      </div>
    </div>
  );
}
