import { Combobox } from '@base-ui/react/combobox';
import type { PlaceSearchResult } from './PlaceSearch';
import { FillMapPinMediumIcon } from '../../../icons';
import { cn } from '../../../utils';
import { Skeleton } from '../../core/skeleton';

export type PanelKind = 'loading' | 'results' | 'empty' | 'selected';

/** 패널 자리에 그릴 내용(사라지는 동안은 마지막 내용) */
export type PanelView = {
  kind: PanelKind;
  results: readonly PlaceSearchResult[];
  selected: Pick<PlaceSearchResult, 'name' | 'address'> | null;
  query: string;
  emptyTitle: string;
  emptyDescription: string | undefined;
  manualInputLabel: string | undefined;
};

// 패널 모션(2026-11-27 사용자 결정): 패널 자리 자체는 처음 나타날 때(투명도 150ms ease-out)와 완전히 없어질 때(100ms ease-in)만 움직임
// 떠 있는 동안 받는 중·결과·결과 없음·고른 장소로 바뀌면 상자는 그대로 두고 안의 내용만 살짝 나타남. 투명도만 바뀌어 동작 줄이기에도 남김(motion.md 「접근성」)
const PANEL_SLOT = [
  'transition-opacity duration-150 ease-out starting:opacity-0',
  'data-leaving:pointer-events-none data-leaving:opacity-0 data-leaving:duration-100 data-leaving:ease-in',
].join(' ');
const CONTENT_ENTER = 'transition-opacity duration-150 ease-out starting:opacity-0';
export const PANEL_LEAVE_MS = 100;

// 받는 중·결과·결과 없음 상자(Figma dropdown)
const SEARCH_BOX =
  'bg-surface-primary border-border-tertiary rounded-r3 p-padding-p3 border shadow-[0px_4px_12px_0px_rgba(0,0,0,0.06)]';
// 고른 장소 칸
const SELECTED_BOX =
  'bg-surface-secondary border-border-tertiary rounded-r3 pl-padding-p8 pr-padding-p6 py-padding-p5 border';
const RESULT_ITEM = 'rounded-r2 flex flex-col gap-0.5 p-2.5 whitespace-nowrap';

// Figma 받는 중 막대 폭(제목·주소 쌍 3줄)
const SKELETON_ROWS = [
  ['w-35', 'w-50'],
  ['w-30', 'w-45'],
  ['w-25', 'w-40'],
] as const;

// 검색어와 같은 첫 부분만 굵게(Figma: 「플로디」 SemiBold + 나머지 Regular)
const HighlightedName = ({ name, query }: { name: string; query: string }) => {
  const keyword = query.trim();
  const index = keyword ? name.toLowerCase().indexOf(keyword.toLowerCase()) : -1;
  if (index < 0) return <span className="typography-body-3-regular">{name}</span>;
  return (
    <span className="typography-body-3-regular">
      {name.slice(0, index)}
      <span className="typography-body-3-semibold">
        {name.slice(index, index + keyword.length)}
      </span>
      {name.slice(index + keyword.length)}
    </span>
  );
};

// 결과 항목 안쪽(Combobox 항목과 사라지는 동안의 정적 사본이 함께 씀)
const ResultRow = ({ result, query }: { result: PlaceSearchResult; query: string }) => (
  <>
    <span className="gap-s3 text-text-secondary flex min-w-0 items-center">
      <span className="truncate">
        <HighlightedName name={result.name} query={query} />
      </span>
      {result.category ? (
        <span className="typography-caption-1-regular text-text-quaternary shrink-0">
          {result.category}
        </span>
      ) : null}
    </span>
    <span className="typography-body-4-regular text-text-quaternary truncate">
      {result.address}
    </span>
  </>
);

type PlaceSearchPanelProps = {
  view: PanelView;
  /** 사라지는 중(마지막 내용의 사본, 누르거나 읽히지 않음) */
  leaving: boolean;
  /** 패널 자리가 나타난 뒤(안쪽 내용만 흐려지며 바뀜) */
  entered: boolean;
  disabled: boolean | undefined;
  changeLabel: string;
  onChangeSelected: () => void;
  /** 결과 없음의 직접 입력(사라지는 동안은 글자만) */
  onManualInput: (() => void) | undefined;
};

/** 입력칸 아래 패널 자리 하나: 받는 중·결과·결과 없음·고른 장소. Combobox.Root 안에서 그림 */
export const PlaceSearchPanel = ({
  view,
  leaving,
  entered,
  disabled,
  changeLabel,
  onChangeSelected,
  onManualInput,
}: PlaceSearchPanelProps) => {
  const contentEnter = entered ? CONTENT_ENTER : undefined;
  return (
    <div
      data-leaving={leaving || undefined}
      // 사라지는 동안의 사본은 누르거나 읽히지 않게 함
      inert={leaving || undefined}
      aria-hidden={leaving || undefined}
      className={PANEL_SLOT}
    >
      {view.kind === 'selected' ? (
        <div data-place-search-box="" className={SELECTED_BOX}>
          <div key="selected" className={cn('gap-s5 flex items-center', contentEnter)}>
            <FillMapPinMediumIcon className="text-icon-primary shrink-0" />
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <p className="typography-body-3-semibold text-text-secondary truncate">
                {view.selected?.name}
              </p>
              <p className="typography-body-4-regular text-text-quaternary truncate">
                {view.selected?.address}
              </p>
            </div>
            <button
              type="button"
              // 비활성 필드에서는 「변경」·「직접 입력하기」도 누를 수 없음
              disabled={disabled}
              onClick={onChangeSelected}
              className="bg-surface-primary border-border-secondary rounded-r4 px-s6 typography-label-s text-text-secondary focus-visible:outline-border-brand flex h-8 shrink-0 cursor-pointer items-center border focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed"
            >
              {changeLabel}
            </button>
          </div>
        </div>
      ) : (
        // 받는 중·결과·결과 없음은 같은 상자를 두고 안의 내용만 바꿈
        <div data-place-search-box="" className={SEARCH_BOX}>
          {view.kind === 'loading' ? (
            <div key="loading" className={contentEnter}>
              {SKELETON_ROWS.map(([title, address]) => (
                <div key={title} aria-hidden="true" className="flex flex-col gap-2 px-2.5 py-3">
                  <Skeleton className={cn('h-3', title)} />
                  <Skeleton className={cn('h-2.5', address)} />
                </div>
              ))}
            </div>
          ) : null}
          {view.kind === 'results' && !leaving ? (
            <Combobox.List key="results" className={cn('gap-s1 flex flex-col', contentEnter)}>
              {(result: PlaceSearchResult) => (
                <Combobox.Item
                  key={result.id}
                  value={result}
                  className={cn(
                    RESULT_ITEM,
                    'data-highlighted:bg-surface-secondary cursor-pointer outline-none',
                  )}
                >
                  <ResultRow result={result} query={view.query} />
                </Combobox.Item>
              )}
            </Combobox.List>
          ) : null}
          {/* 사라지는 동안은 Combobox 목록 대신 마지막 결과의 정적 사본 */}
          {view.kind === 'results' && leaving ? (
            <div className="gap-s1 flex flex-col">
              {view.results.map((result) => (
                <div key={result.id} className={RESULT_ITEM}>
                  <ResultRow result={result} query={view.query} />
                </div>
              ))}
            </div>
          ) : null}
          {view.kind === 'empty' ? (
            // 상자 여백(6) + 안쪽 여백으로 Figma 결과 없음 여백(위아래 20·좌우 12)
            <div
              key="empty"
              className={cn(
                'gap-s8 flex flex-col items-center px-1.5 py-3.5 text-center',
                contentEnter,
              )}
            >
              <div className="gap-s2 flex flex-col items-center">
                <p className="typography-body-3-semibold text-text-secondary">{view.emptyTitle}</p>
                {view.emptyDescription ? (
                  <p className="typography-body-4-regular text-text-quaternary">
                    {view.emptyDescription}
                  </p>
                ) : null}
              </div>
              {leaving && view.manualInputLabel ? (
                <span className="typography-label-s text-text-tertiary px-s6 flex h-8 items-center underline">
                  {view.manualInputLabel}
                </span>
              ) : null}
              {!leaving && onManualInput ? (
                <button
                  type="button"
                  // 비활성 필드에서는 「변경」·「직접 입력하기」도 누를 수 없음
                  disabled={disabled}
                  onClick={onManualInput}
                  className="typography-label-s text-text-tertiary px-s6 rounded-r4 focus-visible:outline-border-brand flex h-8 cursor-pointer items-center underline focus-visible:outline-2 disabled:cursor-not-allowed"
                >
                  {view.manualInputLabel}
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
};
