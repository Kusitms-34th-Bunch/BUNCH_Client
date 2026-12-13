import { Combobox } from '@base-ui/react/combobox';
import { useId, useRef, useState } from 'react';
import { LineSearchMediumIcon } from '../../../icons';
import { cn } from '../../../utils';
import { useKeyboardFocusWithin } from '../keyboardFocus.internal';
import {
  PANEL_LEAVE_MS,
  type PanelKind,
  type PanelView,
  PlaceSearchPanel,
} from './PlaceSearchPanel.internal';
import { usePanelPresence } from './usePanelPresence.internal';
import { useSelectedNotice } from './useSelectedNotice.internal';

export type PlaceSearchResult = {
  id: string;
  /** 장소 이름(검색어와 같은 부분은 굵게) */
  name: string;
  /** 업종(예: `공방`) */
  category?: string | undefined;
  /** 주소 */
  address: string;
};

/** 결과 목록 상태: 검색 전 `idle`, 받는 중 `loading`, 결과 있음 `results`, 결과 없음 `empty` */
export type PlaceSearchStatus = 'idle' | 'loading' | 'results' | 'empty';

/** 결과 항목 타입 T: 호출자가 넘긴 항목(제공자 등 추가 필드 포함)을 `onSelect`로 그대로 돌려줌 */
export type PlaceSearchProps<T extends PlaceSearchResult = PlaceSearchResult> = {
  /** 보이는 라벨(예: `장소검색`) */
  label: string;
  /** 필수 항목이면 라벨 뒤 별표와 `aria-required` */
  required?: boolean | undefined;
  /** 검색어(제어 컴포넌트). 검색 요청은 호출자가 이 값으로 함 */
  query: string;
  onQueryChange: (_query: string) => void;
  /** 결과 목록 상태. 검색어가 비면 `idle`로 둠(「변경」 뒤 비운 채 벗어날 때 고른 장소로 되돌리려면 필요) */
  status: PlaceSearchStatus;
  results: readonly T[];
  /** 결과를 골랐을 때. 입력칸에 장소 이름이 들어가고(`onQueryChange`도 불림) 패널은 고른 장소 칸으로 바뀜 */
  onSelect: (_result: T) => void;
  /** 고른 장소. 다시 입력하기 전까지 패널에 장소 칸을 보여 주고, 다시 입력하면 검색 패널로 바뀜(「변경」 뒤 비운 채 벗어나거나 Esc면 되돌림) */
  selected?: Pick<PlaceSearchResult, 'name' | 'address'> | null | undefined;
  /** 장소 칸의 「변경」을 눌렀을 때. 누르면 입력칸을 비우고 초점을 줘 바로 새로 입력할 수 있게 함(고른 값은 호출자가 새로 고를 때까지 유지) */
  onChangeSelected?: (() => void) | undefined;
  /** 「변경」 버튼 글자 */
  changeLabel?: string | undefined;
  placeholder?: string | undefined;
  /** 결과 없음 제목(예: `'플로디'에 대한 검색 결과가 없어요`) */
  emptyTitle: string;
  /** 결과 없음 안내(예: `주소로 다시 검색하거나 직접 입력해 주세요`) */
  emptyDescription?: string | undefined;
  /** 결과 없음의 직접 입력 버튼. 없으면 버튼을 숨김 */
  manualInput?: { label: string; onClick: () => void } | undefined;
  /** 받는 중을 스크린 리더에 알릴 글자(예: `장소를 찾는 중`) */
  loadingLabel: string;
  /** 결과가 나왔을 때 스크린 리더에 알릴 글자(예: `(count) => \`결과 ${count}건\``). 없으면 결과 건수는 낭독하지 않음 */
  formatResultsLabel?: ((_count: number) => string) | undefined;
  /** 결과를 골랐을 때 스크린 리더에 알릴 글자(예: `(name) => \`${name} 선택됨\``). 없으면 선택은 낭독하지 않음 */
  formatSelectedLabel?: ((_name: string) => string) | undefined;
  disabled?: boolean | undefined;
  className?: string | undefined;
};

/**
 * 어드민 장소 검색(Figma `어드민 컴포넌트` > `Place Search`): 라벨 + 검색 입력 + 결과 목록(받는 중·결과) + 결과 없음 + 고른 장소 칸
 * 검색 요청·결과는 호출자가 `status`·`results`로 넘김. combobox 역할·방향키로 결과 고르기는 Base UI Combobox 담당
 * 목록·결과 없음은 Figma처럼 입력칸 아래 자리(문서 흐름)에 그림(Base UI Combobox inline)
 */
export const PlaceSearch = <T extends PlaceSearchResult>({
  label,
  required = false,
  query,
  onQueryChange,
  status,
  results,
  onSelect,
  selected,
  onChangeSelected,
  changeLabel = '변경',
  placeholder,
  emptyTitle,
  emptyDescription,
  manualInput,
  loadingLabel,
  formatResultsLabel,
  formatSelectedLabel,
  disabled,
  className,
}: PlaceSearchProps<T>) => {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const keyboardFocusProps = useKeyboardFocusWithin();
  const selectedNotice = useSelectedNotice(formatSelectedLabel);

  // 고른 뒤 다시 입력하는 중인지(검색어 입력 또는 「변경」). 고르거나 Esc·비운 채 벗어나 되돌리거나 바깥에서 고른 장소가 바뀌면 false
  // 호출자가 렌더마다 새 객체를 넘겨도 풀리지 않게 참조가 아닌 이름·주소 값으로 비교
  const [editedAfterSelect, setEditedAfterSelect] = useState(false);
  const selectedKey = selected ? `${selected.name}\n${selected.address}` : null;
  const [prevSelectedKey, setPrevSelectedKey] = useState(selectedKey);
  if (selectedKey !== prevSelectedKey) {
    setPrevSelectedKey(selectedKey);
    setEditedAfterSelect(false);
  }

  // 입력칸 아래 패널 자리 하나에 내용만 바꿔 보여 줌: 검색 중이면 검색 패널, 아니면 고른 장소 칸
  // 고른 장소가 있으면 다시 입력하기 전까지 장소 칸(고른 뒤 다시 열려도 장소 칸)
  const isSearching = status !== 'idle' && (!selected || editedAfterSelect);
  // 다시 입력하는 중이면 고른 장소 칸은 숨김(「변경」 직후 빈 입력칸 아래도 비어 있음)
  const showSelected = Boolean(selected) && !editedAfterSelect;

  // 사용자가 입력칸에 친 글자로 검색어를 바꿈(고른 뒤면 다시 입력하는 중)
  const changeQueryByTyping = (next: string) => {
    selectedNotice.clear();
    setEditedAfterSelect(true);
    onQueryChange(next);
  };

  // 고른 장소 이름으로 되돌려 장소 칸으로 돌아감
  const restoreSelected = () => {
    if (!selected) return;
    onQueryChange(selected.name);
    setEditedAfterSelect(false);
    // 장소 칸이 다시 나타난 것을 고를 때와 같은 글자로 알림(formatSelectedLabel이 없으면 비움)
    selectedNotice.announce(selected.name);
  };
  const listVisible = isSearching && status === 'results';

  // 패널 자리에 보일 내용 종류(없으면 패널 자리 없음)
  // isSearching이면 status는 idle이 아님
  const panelKind: PanelKind | null = isSearching
    ? status
    : selected && showSelected
      ? 'selected'
      : null;
  // 보이는 동안 마지막 내용을 기억했다가 없어질 때 그 내용으로 흐려지며 사라짐
  // 내용(종류·결과 id·검색어·문구·고른 장소)이 바뀔 때만 갱신(호출자가 렌더마다 새 배열·객체를 넘겨도 값으로 비교)
  const panelKey =
    panelKind === null
      ? null
      : [
          panelKind,
          panelKind === 'results' ? results.map((result) => result.id).join(',') : '',
          panelKind === 'results' ? query : '',
          panelKind === 'empty'
            ? [emptyTitle, emptyDescription, manualInput?.label].join('\t')
            : '',
          panelKind === 'selected' ? selectedKey : '',
        ].join('\n');
  const panel = usePanelPresence<PanelView>(
    panelKey,
    panelKind === null
      ? null
      : {
          kind: panelKind,
          results,
          selected: selected ?? null,
          query,
          emptyTitle,
          emptyDescription,
          manualInputLabel: manualInput?.label,
        },
    PANEL_LEAVE_MS,
  );

  // 항상 있는 알림 영역의 글자만 바꿔 받는 중·결과·결과 없음을 낭독
  const announcement = !isSearching
    ? selectedNotice.notice
    : status === 'loading'
      ? loadingLabel
      : status === 'empty'
        ? emptyTitle
        : status === 'results'
          ? (formatResultsLabel?.(results.length) ?? '')
          : '';

  return (
    <div className={cn('gap-s4 flex w-full flex-col', className)}>
      <label
        htmlFor={inputId}
        className="typography-body-3-semibold text-text-secondary gap-s2 flex items-center"
      >
        {label}
        {/* 필수는 입력칸 라벨(LabeledTextField)과 같은 검정 「*」(입력칸의 aria-required가 낭독) */}
        {required ? (
          <span
            aria-hidden="true"
            className="typography-body-1-semi-bold text-icon-secondary shrink-0"
          >
            *
          </span>
        ) : null}
      </label>
      <Combobox.Root
        items={results}
        // 결과는 호출자가 검색해 넘기므로 자체 거르기 끔
        filter={null}
        inputValue={query}
        onInputValueChange={(next, details) => {
          // 목록이 닫힐 때 Base UI가 입력값을 선택값 글자로 맞추며 지우는 경우(선택값을 두지 않음)는 검색어를 유지
          if (details.reason === 'input-clear') return;
          // Esc는 직접 처리(다시 입력 중이면 고른 장소로 되돌림, 아니면 그대로)해 Base UI의 Esc 비우기는 무시
          if (details.reason === 'escape-key') return;
          if (details.reason === 'input-change') {
            changeQueryByTyping(next);
            return;
          }
          selectedNotice.clear();
          onQueryChange(next);
        }}
        value={null}
        onValueChange={(result: T | null) => {
          if (!result) return;
          // inline 목록은 고른 이름을 입력칸에 넣지 않아 직접 반영(Figma Selected: 입력칸에 장소 이름)
          onQueryChange(result.name);
          setEditedAfterSelect(false);
          selectedNotice.announce(result.name);
          onSelect(result);
        }}
        itemToStringLabel={(result: T) => result.name}
        // Figma처럼 목록을 팝업이 아닌 입력칸 아래 자리(문서 흐름)에 그림
        inline
        open={listVisible}
        disabled={disabled}
      >
        <div
          {...keyboardFocusProps}
          className={cn(
            'bg-surface-primary border-border-tertiary rounded-r3 px-padding-p8 gap-s5 flex h-11.75 w-full items-center border',
            'data-focus-keyboard:outline-border-brand data-focus-keyboard:outline-2 data-focus-keyboard:outline-offset-2',
            disabled && 'opacity-(--semantic-opacity-disabled)',
          )}
        >
          <LineSearchMediumIcon className="text-icon-quaternary shrink-0" />
          <Combobox.Input
            ref={inputRef}
            id={inputId}
            aria-required={required || undefined}
            // inline이면 Base UI가 항상 펼쳐짐으로 표시해 실제로 목록이 보일 때만 펼쳐짐으로 덮어씀
            aria-expanded={listVisible}
            placeholder={placeholder}
            onChange={(event) => {
              // Base UI는 한글 등 조합이 끝날 때까지 입력값 변경을 알리지 않아(조합 중 목록을 거르지 않으려고) 검색어가 마지막 글자 없이 멈춤
              // 결과는 호출자가 검색해 넘기므로 조합 중인 글자도 검색어로 넘김(입력칸 표시는 Base UI가 조합 값으로 유지)
              if (event.nativeEvent instanceof InputEvent && event.nativeEvent.isComposing) {
                changeQueryByTyping(event.currentTarget.value);
              }
            }}
            onKeyDown={(event) => {
              // Esc: 다시 입력하는 중 고른 장소가 있으면 그 이름으로 되돌려 장소 칸으로 돌아감
              if (
                event.key === 'Escape' &&
                !event.nativeEvent.isComposing &&
                editedAfterSelect &&
                selected
              ) {
                event.preventDefault();
                restoreSelected();
              }
            }}
            onBlur={() => {
              // 「변경」 뒤 비운 채 벗어나면 빈 입력칸과 고른 값이 어긋나지 않게 되돌림
              // 검색 패널이 보이는 동안은 결과·직접 입력을 누르는 중일 수 있어 되돌리지 않음
              if (editedAfterSelect && selected && !query.trim() && !isSearching) restoreSelected();
            }}
            className="typography-body-3-semibold text-text-tertiary placeholder:text-text-quinary min-w-0 flex-1 bg-transparent outline-none disabled:cursor-not-allowed"
          />
          {/* 받는 중·결과 건수·결과 없음 알림(항상 두고 글자만 바꿈) */}
          <Combobox.Status className="sr-only">{announcement}</Combobox.Status>
        </div>
        {/* 입력칸 아래 8px(바깥 gap spacing-s4)에 패널 자리 하나: 받는 중·결과·결과 없음·고른 장소 */}
        {panel.view ? (
          <PlaceSearchPanel
            view={panel.view}
            leaving={panel.leaving}
            entered={panel.entered}
            disabled={disabled}
            changeLabel={changeLabel}
            onChangeSelected={() => {
              onChangeSelected?.();
              selectedNotice.clear();
              // 입력칸을 비우고 초점을 줘 바로 새 검색어를 입력하게 함(고른 값은 새로 고를 때까지 유지)
              onQueryChange('');
              setEditedAfterSelect(true);
              inputRef.current?.focus();
            }}
            onManualInput={
              manualInput
                ? () => {
                    manualInput.onClick();
                    // 결과 없음 패널이 사라져도 초점을 잃지 않게 입력칸으로
                    inputRef.current?.focus();
                  }
                : undefined
            }
          />
        ) : null}
      </Combobox.Root>
    </div>
  );
};
