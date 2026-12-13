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

// 맨 아래까지 스무스하게 내려가는 시간
const GLIDE_MS = 400;
// 그 뒤에도 달력 자리가 다 늘어날 때까지 맨 아래에 붙여 둠(높이를 잰 뒤 늘기 시작해 여유를 더함)
const SETTLE_MS = Math.max(GLIDE_MS, DATE_PICKER_SPACE_MOTION_MS + 150);
// 페이지 높이가 이만큼 연속한 프레임 동안 그대로면 자리가 다 늘었다고 봄
const STABLE_FRAMES = 6;
// 어떤 경우에도 이 시간 뒤에는 멈춤(사용자 스크롤과 오래 다투지 않게)
const MAX_FOLLOW_MS = 1500;
const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;
// 사용자가 직접 스크롤하는 키(방향키는 달력 안 날짜 이동에 써서 뺌)
const SCROLL_KEYS = new Set(['PageUp', 'PageDown', 'Home', 'End']);

/**
 * 달력을 열면 어디서 열었든 페이지 맨 아래(빠른 선택·하단 버튼)까지 스무스하게 이동
 * 이동 중에도 달력 자리가 늘어 맨 아래가 계속 바뀌므로, 매 프레임 그때의 맨 아래를 향해 감속하며 따라감
 * (브라우저 smooth 스크롤은 처음 정한 목적지에서 멈춰 자리가 다 늘면 덜 내려감). 동작 줄이기면 바로 맨 아래. 멈추는 함수를 돌려줌
 * 시간은 첫 프레임부터 셈: 달력을 처음 그리느라 첫 프레임이 늦으면 연 순간부터 센 시간이 이미 지나 자리가 늘기 전에 끝나 버림
 * 이동이 끝나도 페이지 높이가 몇 프레임 그대로일 때까지 맨 아래를 따라감. 사용자가 휠·터치·스크롤 키로 직접 움직이면 바로 멈춤
 */
const glideToBottom = () => {
  const root = document.documentElement;
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const startY = window.scrollY;
  let startedAt: number | undefined;
  let lastHeight = -1;
  let stableFrames = 0;
  let frame = 0;
  const step = (now: number) => {
    startedAt ??= now;
    const elapsed = now - startedAt;
    const height = root.scrollHeight;
    stableFrames = height === lastHeight ? stableFrames + 1 : 0;
    lastHeight = height;
    const bottom = height - window.innerHeight;
    const progress = reduce ? 1 : easeOutCubic(Math.min(elapsed / GLIDE_MS, 1));
    window.scrollTo({ top: startY + (bottom - startY) * progress, behavior: 'instant' });
    const settled = elapsed >= SETTLE_MS && stableFrames >= STABLE_FRAMES;
    if (!settled && elapsed < MAX_FOLLOW_MS) frame = requestAnimationFrame(step);
    else stop();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (SCROLL_KEYS.has(event.key)) stop();
  };
  const stop = () => {
    cancelAnimationFrame(frame);
    window.removeEventListener('wheel', stop);
    window.removeEventListener('touchstart', stop);
    window.removeEventListener('keydown', onKeyDown);
  };
  window.addEventListener('wheel', stop, { passive: true });
  window.addEventListener('touchstart', stop, { passive: true });
  window.addEventListener('keydown', onKeyDown);
  frame = requestAnimationFrame(step);
  return stop;
};

/**
 * 노출 기간(기능명세 9.4.9): 시작·종료 달력과 빠른 선택 1주·2주·4주
 * 시작일은 오늘부터, 종료일은 시작일(지난 시작일이면 오늘)부터 고를 수 있음. 날짜를 직접 바꾸면 빠른 선택 눌림을 풂
 */
export function PeriodField({ start, end, onChange, startLocked, today }: PeriodFieldProps) {
  const id = useId();
  const [pressedWeeks, setPressedWeeks] = useState<number | null>(null);
  // 진행 중인 맨 아래 이동(사라질 때 멈춤)
  const stopGlideRef = useRef<(() => void) | undefined>(undefined);
  useEffect(() => () => stopGlideRef.current?.(), []);
  // 열릴 때만 시작. 닫힘 알림으로는 멈추지 않음(시작일에서 종료일로 옮겨 열 때 앞 칸의 닫힘이 새 이동을 끊지 않게)
  const glideOnOpen = (open: boolean) => {
    if (!open) return;
    stopGlideRef.current?.();
    stopGlideRef.current = glideToBottom();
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
              onOpenChange={glideOnOpen}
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
              onOpenChange={glideOnOpen}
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
