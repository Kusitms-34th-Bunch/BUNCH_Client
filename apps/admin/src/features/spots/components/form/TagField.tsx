import { ChipButton, cn, fieldText, LineCloseSmallIcon } from '@app/design-system';
import { useId, useRef, useState } from 'react';
import { SPOT_LIMITS } from '../../lib/spotForm';

// 기능명세 9.4.7 문구
const text = {
  label: '태그',
  placeholder: '태그 입력 후 Enter (태그 당 10자)',
} as const;

type TagFieldProps = {
  value: string[];
  onChange: (_tags: string[]) => void;
};

/**
 * 태그(기능명세 9.4.7): Enter로 만들고 입력란 안에 칩(ChipButton Solid S)으로 보여 줌. 칩을 누르면 지움
 * 최대 4개·태그당 10자, 빈 값·공백·이미 있는 태그는 만들지 않음, 4개면 입력란을 막음
 */
export function TagField({ value, onChange }: TagFieldProps) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [draft, setDraft] = useState('');
  const full = value.length >= SPOT_LIMITS.tagCount;

  const add = () => {
    const tag = draft.trim();
    if (tag === '' || value.includes(tag) || full) return;
    onChange([...value, tag]);
    setDraft('');
    // 4개째면 입력란이 막혀 초점을 잃으므로 마지막 칩으로
    if (value.length + 1 >= SPOT_LIMITS.tagCount) {
      requestAnimationFrame(() =>
        listRef.current?.querySelector<HTMLElement>('li:last-child button')?.focus(),
      );
    }
  };

  const remove = (tag: string) => {
    onChange(value.filter((item) => item !== tag));
    // 누른 칩이 사라지므로 입력란으로 초점
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  return (
    <div className="gap-s3 flex w-full flex-col items-end">
      <div className="gap-s2 flex w-full flex-col items-start">
        <label htmlFor={`${id}-input`} className="typography-body-3-semibold text-text-secondary">
          {text.label}
        </label>
        {/* 입력창 모양(TextField: 높이 47·radius 10·테두리 border-secondary)에 칩과 입력을 한 줄로 */}
        <div
          className={cn(
            'gap-s3 rounded-r5 border-border-secondary bg-surface-primary px-padding-p8 focus-within:border-primitive-gray-700 flex min-h-11.75 w-full flex-wrap items-center border py-1.75',
            'forced-colors:focus-within:outline-2 forced-colors:focus-within:outline-offset-2',
          )}
        >
          {value.length > 0 ? (
            <ul ref={listRef} className="gap-s3 flex flex-wrap">
              {value.map((tag) => (
                <li key={tag}>
                  <ChipButton
                    rightIcon={<LineCloseSmallIcon aria-hidden />}
                    aria-label={`${tag} 태그 지우기`}
                    onClick={() => remove(tag)}
                  >
                    {tag}
                  </ChipButton>
                </li>
              ))}
            </ul>
          ) : null}
          <input
            ref={inputRef}
            id={`${id}-input`}
            value={draft}
            maxLength={SPOT_LIMITS.tagLength}
            disabled={full}
            enterKeyHint="enter"
            placeholder={value.length === 0 ? text.placeholder : undefined}
            aria-describedby={`${id}-hint ${id}-count`}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              // 한글 조합 중 Enter는 조합 확정이라 태그를 만들지 않음
              if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
              event.preventDefault();
              add();
            }}
            className={cn(
              fieldText,
              'py-padding-p1 min-w-20 focus:outline-none focus:placeholder:text-transparent disabled:cursor-not-allowed',
            )}
          />
        </div>
      </div>
      {/* 안내 글자는 칩이 생기면 사라지는 placeholder라 낭독용으로 늘 연결 */}
      <span id={`${id}-hint`} className="sr-only">
        {text.placeholder}
      </span>
      <span id={`${id}-count`} className="typography-body-4-regular text-text-tertiary">
        {value.length}/{SPOT_LIMITS.tagCount}
      </span>
    </div>
  );
}
