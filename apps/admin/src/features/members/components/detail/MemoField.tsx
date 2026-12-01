import { cn } from '@app/design-system';
import { useId } from 'react';
import { countGraphemes } from '../../lib/memo';

const OVER_LIMIT = '입력 가능한 글자 수를 초과했어요.';

export type MemoFieldProps = {
  label: string;
  value: string;
  onChange: (_value: string) => void;
  maxLength: number;
  placeholder?: string | undefined;
  className?: string | undefined;
};

/**
 * 관리자 내부 메모 입력란(Figma 회원 상세 「내부 메모」, 기능명세 9.2.8): 입력칸 오른쪽 아래 「n/최대」
 * 입력을 자르지 않고 넘으면 아래에 오류 문구(명세 예외 처리). 신고 처리 화면에서도 쓰게 되면 앱 공용으로 이동
 */
export function MemoField({
  label,
  value,
  onChange,
  maxLength,
  placeholder,
  className,
}: MemoFieldProps) {
  const id = useId();
  const count = countGraphemes(value);
  const over = count > maxLength;

  return (
    <div className={cn('gap-s4 flex flex-col', className)}>
      <label htmlFor={id} className="typography-body-3-semibold text-text-primary">
        {label}
      </label>
      <div
        className={cn(
          'bg-surface-primary border-border-secondary rounded-r5 px-padding-p8 py-padding-p5 gap-s4 flex flex-col border',
          'focus-within:border-border-strong-lighter',
        )}
      >
        <textarea
          id={id}
          rows={1}
          value={value}
          placeholder={placeholder}
          aria-invalid={over || undefined}
          aria-describedby={`${id}-count${over ? ` ${id}-error` : ''}`}
          onChange={(event) => onChange(event.target.value)}
          className="typography-body-3-regular text-text-secondary placeholder:text-text-quinary field-sizing-content min-h-6 resize-none bg-transparent outline-none"
        />
        <p id={`${id}-count`} className="typography-body-4-regular text-text-tertiary self-end">
          {count}/{maxLength}
        </p>
      </div>
      {over ? (
        <p
          id={`${id}-error`}
          role="alert"
          className="typography-caption-1-medium text-system-fail-text"
        >
          {OVER_LIMIT}
        </p>
      ) : null}
    </div>
  );
}
