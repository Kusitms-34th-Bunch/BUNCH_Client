import { Button, LineAddLargeIcon, PageHeader } from '@app/design-system';
import { Dropdown, Tab, TabList } from '@app/design-system/admin';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useRef, useState } from 'react';
import type { SpotRow } from '@/api/spots/types';
import { spotsQueryOptions, useSpotSearchCheck } from '@/api/spots/queries';
import { Pagination } from '@/components/common/Pagination';
import { SearchForm } from '@/components/common/SearchForm';
import { MEDIA_ROW_HEIGHT, useFittingRowCount } from '@/hooks/useFittingRowCount';
import { useKeepPageInRange } from '@/hooks/useKeepPageInRange';
import { useRetryState } from '@/hooks/useRetryState';
import { useSkeletonOnSwitch } from '@/hooks/useSkeletonOnSwitch';
import { TEMPORARY_ERROR } from '@/lib/messages';
import { useSpotsListState } from '../listReturn';
import {
  EMPTY_TAB_TEXT,
  MIN_ROWS_PER_PAGE,
  SPOT_FIELD_ITEMS,
  SPOT_TAB_LABEL,
  SPOT_TABS,
  SPOT_FIELDS,
  EMPTY_SEARCH_TEXT,
} from '../model';
import { toSpotsParams, type SpotsSearch } from '../search';
import { SpotDrawer } from './detail/SpotDrawer';
import { SpotsTable } from './SpotsTable';

const routeApi = getRouteApi('/_admin/spots');

const text = {
  title: '번치 스팟 관리',
  // Figma 헤더의 오타(BUNCH SOPT)는 기능명세 9.4.1대로 고침
  description: '피드 번들 사이에 보이는 BUNCH SPOT 카드의 등록과 노출을 관리해요.',
  tabs: '노출 상태',
  field: '조회 조건',
  searchLabel: '번치 스팟 검색',
  searchPlaceholder: '장소명을 검색해주세요.',
  register: '번치 스팟 등록',
  sort: '정렬',
  loading: '번치 스팟 목록을 불러오는 중',
} as const;

const SORT_ITEMS = [
  { value: 'latest', label: '최신순' },
  { value: 'oldest', label: '오래된순' },
];

const pick = <T extends string>(values: readonly T[], value: string | null): T | undefined =>
  values.find((item) => item === value);

/** 번치 스팟 관리 화면(기능명세 9.4.1~9.4.4): 노출 상태 탭·조회 조건·검색·정렬·표·페이지 */
export function SpotsScreen() {
  const search = routeApi.useSearch();
  const navigate = routeApi.useNavigate();
  // 한 페이지 행 수는 창 높이에 맞춰 계산, 재기 전에는 요청하지 않음(크기가 바뀌어 두 번 받지 않게)
  const tableRef = useRef<HTMLDivElement>(null);
  // 썸네일 행이라 글자 행보다 높음
  const fittedRows = useFittingRowCount(tableRef, MIN_ROWS_PER_PAGE, MEDIA_ROW_HEIGHT);
  const params = toSpotsParams(search, fittedRows ?? MIN_ROWS_PER_PAGE);
  const { data, isError, isPlaceholderData, refetch } = useQuery({
    ...spotsQueryOptions(params),
    enabled: fittedRows !== null,
  });
  // 다시 받는 동안에도 안내·버튼을 둬 누른 버튼의 초점을 지킴
  // 조건을 바꿔 이전 값을 대신 보여 주는 동안(placeholder)은 받은 값으로 치지 않음(다시 시도 중 버튼 유지)
  const retry = useRetryState({
    isError,
    hasData: data !== undefined && !isPlaceholderData,
    queryKey: JSON.stringify(params),
  });
  // 「다시 시도」를 보이는 동안은 대신 보여 주던 이전 값(행·건수)을 숨김
  const shown = retry.showRetry ? undefined : data;
  // 탭을 바꾼 직후에는 이전 탭 행·건수·페이지 대신 Skeleton(탭 건수는 그대로)
  const list = useSkeletonOnSwitch(params.tab, {
    isPlaceholderData,
    hasData: data !== undefined && !isPlaceholderData,
  })
    ? undefined
    : shown;
  const checkSearch = useSpotSearchCheck();
  // 등록·수정을 마치면 지금 탭·페이지로 돌아오게 이동 기록에 남김
  const listState = useSpotsListState();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  // 노출 중지로 연 행이 지금 탭 목록에서 빠지면 상세를 닫은 뒤 초점을 건수 요약으로
  const summaryRef = useRef<HTMLParagraphElement>(null);

  // 탭·조회 조건·검색·정렬을 바꾸면 1페이지로, 나머지 조건은 유지
  const updateSearch = (patch: Partial<SpotsSearch>) =>
    void navigate({ search: (prev) => ({ ...prev, ...patch }) });

  useKeepPageInRange({
    rowsPerPage: fittedRows,
    page: params.page,
    pageCount: isPlaceholderData ? undefined : data?.pageCount,
    replacePage: (page) =>
      void navigate({
        search: (prev) => ({ ...prev, page: page > 1 ? page : undefined }),
        replace: true,
      }),
  });

  return (
    <div className="gap-s12 flex flex-col">
      <PageHeader title={text.title} description={text.description} className="p-0" />
      <div className="gap-s16 flex flex-col">
        <TabList
          aria-label={text.tabs}
          value={params.tab}
          onValueChange={(value) => {
            const tab = pick(SPOT_TABS, value);
            if (!tab) return;
            updateSearch({ tab: tab === 'all' ? undefined : tab, page: undefined });
          }}
        >
          {SPOT_TABS.map((tab) => (
            <Tab key={tab} value={tab} count={shown?.tabCounts[tab]}>
              {SPOT_TAB_LABEL[tab]}
            </Tab>
          ))}
        </TabList>
        <div className="gap-s10 flex flex-col">
          {/* Figma 조회 줄(8377:126132): 조회 조건·검색창 16, 오른쪽 끝에 등록 버튼 */}
          <div className="flex items-start justify-between">
            <div className="gap-s8 flex items-start">
              <Dropdown
                aria-label={text.field}
                items={SPOT_FIELD_ITEMS}
                value={params.field}
                onValueChange={(value) =>
                  updateSearch({
                    field: pick(SPOT_FIELDS, value),
                    page: undefined,
                  })
                }
                className="w-49.25"
              />
              <SearchForm
                label={text.searchLabel}
                placeholder={text.searchPlaceholder}
                // URL 검색어(뒤로 가기 포함)·탭·조회 조건이 바뀌면 입력값·오류 문구를 URL 기준으로 다시 시작
                resetKey={`${search.q ?? ''}|${params.tab}|${params.field}`}
                initialKeyword={search.q ?? ''}
                // 결과 유무는 선택한 탭 기준(서버가 탭 안에서 검색)
                checkResult={(keyword) => checkSearch({ ...params, q: keyword, page: 1 })}
                onSearch={(keyword) => updateSearch({ q: keyword, page: undefined })}
                // 반영한 검색어가 있을 때만 검색 전 조건으로(기능명세 9.4.3 상세 동작 4)
                onClear={() => {
                  if (search.q) updateSearch({ q: undefined, page: undefined });
                }}
              />
            </div>
            {/* 등록 화면은 모든 입력값이 빈 상태로 열기(기능명세 9.4.4 상세 동작 4) */}
            <Button
              leftIcon={<LineAddLargeIcon />}
              onClick={() => void navigate({ to: '/spots/new', state: listState })}
            >
              {text.register}
            </Button>
          </div>
          <div className="gap-s12 flex flex-col items-center">
            <div className="gap-s6 flex w-full flex-col">
              <div className="flex items-center justify-between">
                {/* 조건을 바꿔 건수가 달라지면 읽힘 */}
                <p
                  ref={summaryRef}
                  role="status"
                  tabIndex={-1}
                  className="gap-s4 text-text-secondary flex items-center outline-none"
                >
                  <span className="typography-body-3-semibold">전체</span>
                  <span className="typography-body-4-regular">
                    {list ? (
                      `${list.total}개`
                    ) : (
                      <span className="sr-only">{isError ? TEMPORARY_ERROR : text.loading}</span>
                    )}
                  </span>
                </p>
                <Dropdown
                  aria-label={text.sort}
                  size="sm"
                  items={SORT_ITEMS}
                  value={params.sort}
                  onValueChange={(value) =>
                    updateSearch({
                      sort: value === 'oldest' ? 'oldest' : undefined,
                      page: undefined,
                    })
                  }
                  className="w-43.75"
                />
              </div>
              <div ref={tableRef}>
                <SpotsTable
                  rows={list?.items}
                  skeletonRows={params.size}
                  failed={retry.showRetry}
                  onRetry={() => retry.retry(refetch, () => summaryRef.current)}
                  retrying={retry.retrying}
                  // 검색어가 있으면 검색 결과 없음, 없으면 탭별 0건 문구(기능명세 9.4.3·9.4.4 예외)
                  emptyText={params.q ? EMPTY_SEARCH_TEXT : EMPTY_TAB_TEXT[params.tab]}
                  selectedId={drawerOpen ? selectedId : null}
                  onSelect={(row: SpotRow) => {
                    // 임시 저장은 상세 대신 등록 화면에 저장한 값을 채워 이어서 작성(기능명세 9.4.4 예외)
                    if (row.status === 'draft') {
                      void navigate({
                        to: '/spots/new',
                        search: { draft: row.id },
                        state: listState,
                      });
                      return;
                    }
                    setSelectedId(row.id);
                    setDrawerOpen(true);
                  }}
                />
              </div>
            </div>
            {list && list.total > 0 ? (
              <Pagination
                page={Math.min(params.page, list.pageCount)}
                pageCount={list.pageCount}
                onPageChange={(page) => updateSearch({ page: page > 1 ? page : undefined })}
              />
            ) : null}
          </div>
        </div>
      </div>
      <SpotDrawer
        spotId={selectedId}
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        finalFocus={() =>
          (selectedId !== null &&
            tableRef.current?.querySelector<HTMLElement>(`[data-row-id="${selectedId}"]`)) ||
          summaryRef.current
        }
      />
    </div>
  );
}
