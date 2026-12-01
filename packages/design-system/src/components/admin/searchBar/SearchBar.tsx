import { useId, useRef, type ComponentProps } from 'react';
import { LineCloseSmallIcon, LineSearchMediumIcon } from '../../../icons';
import { cn } from '../../../utils';
import { useKeyboardFocusWithin } from '../keyboardFocus.internal';

export type SearchBarProps = Omit<ComponentProps<'input'>, 'type' | 'aria-label'> & {
  /** 보이는 라벨이 없어 접근성 이름 필수(예: "장소명 검색") */
  'aria-label': string;
  /** 지우기 버튼을 누르면 부름. 넘기면 검색어가 1자 이상일 때 오른쪽에 지우기 버튼을 보여 줌 */
  onClear?: (() => void) | undefined;
  /** 지우기 버튼의 접근성 이름. 기본 「검색어 지우기」 */
  clearLabel?: string | undefined;
  /** 오류 문구(예: 검색 결과 없음). 있으면 입력창 아래 빨간 글자로 보이고 입력창에 `aria-invalid` 적용 */
  error?: string | undefined;
  /** 바깥 묶음(입력창 + 오류 문구)에 적용 */
  className?: string | undefined;
};

/**
 * 어드민 검색 입력창(Figma `어드민 컴포넌트` > `SearchBar`): 검색 아이콘 + 한 줄 입력 + 지우기 버튼, Default·Focused·Filled·Error·Disabled
 * 제출(검색 버튼·Enter)은 호출자가 감싸는 form 담당. core `SearchField`(모바일 form 검색창)와 규격이 다른 별도 컴포넌트
 */
export const SearchBar = ({
  className,
  disabled,
  onClear,
  clearLabel = '검색어 지우기',
  error,
  id,
  value,
  'aria-describedby': ariaDescribedBy,
  ...props
}: SearchBarProps) => {
  const keyboardFocusProps = useKeyboardFocusWithin();
  const inputRef = useRef<HTMLInputElement>(null);
  const generatedId = useId();
  const errorId = `${id ?? generatedId}-error`;
  const showClear = onClear !== undefined && String(value ?? '').length > 0 && !disabled;
  const describedBy =
    [error ? errorId : null, ariaDescribedBy].filter(Boolean).join(' ') || undefined;

  return (
    <div className={cn('gap-s3 flex w-full flex-col', className)}>
      <div
        {...keyboardFocusProps}
        className={cn(
          'bg-surface-primary border-border-tertiary rounded-r3 px-padding-p8 py-padding-p5 gap-s5 flex h-12 w-full items-center border',
          // Figma Focused: 테두리만 진해짐(마우스로 눌러도). 키보드로 들어오면 윤곽을 더함
          'focus-within:border-border-strong-lighter',
          'data-focus-keyboard:outline-border-brand data-focus-keyboard:outline-2 data-focus-keyboard:outline-offset-2',
          disabled && 'opacity-(--semantic-opacity-disabled)',
        )}
      >
        <LineSearchMediumIcon className="text-icon-quaternary shrink-0" />
        <input
          ref={inputRef}
          type="search"
          id={id}
          value={value}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            'typography-body-3-semibold text-text-tertiary placeholder:text-text-disabled min-w-0 flex-1 bg-transparent outline-none',
            // 브라우저 기본 지우기 버튼 숨김(Figma 지우기 버튼을 따로 그림)
            '[&::-webkit-search-cancel-button]:appearance-none',
            'disabled:cursor-not-allowed',
          )}
          {...props}
        />
        {showClear ? (
          <button
            type="button"
            aria-label={clearLabel}
            onClick={() => {
              onClear();
              // 지운 뒤 바로 다시 입력할 수 있게 입력칸으로 초점을 돌려 둠
              inputRef.current?.focus();
            }}
            className={cn(
              'bg-overlay-hover text-icon-secondary flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-full',
              'focus-visible:outline-border-brand focus-visible:outline-2 focus-visible:outline-offset-2',
            )}
          >
            <LineCloseSmallIcon />
          </button>
        ) : null}
      </div>
      {error ? (
        <p
          id={errorId}
          role="alert"
          className="typography-caption-1-medium text-system-fail-text px-padding-p8"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
};
