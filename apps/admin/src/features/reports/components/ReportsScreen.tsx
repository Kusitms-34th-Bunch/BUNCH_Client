import { PageHeader, toast } from '@app/design-system';
import { Dropdown, Tab, TabList } from '@app/design-system/admin';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useEffect, useId, useRef, useState } from 'react';
import type { ReportRow } from '@/api/reports/types';
import { reportsQueryOptions, useReportSearchCheck } from '@/api/reports/queries';
import { Pagination } from '@/components/common/Pagination';
import { SearchForm } from '@/components/common/SearchForm';
import { useFittingRowCount } from '@/hooks/common/useFittingRowCount';
import { TEMPORARY_ERROR } from '@/lib/messages';
import { REPORT_REASON_LABEL, REPORT_STATUS_LABEL, TARGET_LABEL } from '@/lib/reportLabels';
import {
  EMPTY_FILTER_TEXT,
  EMPTY_TAB_TEXT,
  MIN_ROWS_PER_PAGE,
  REPORT_REASONS,
  REPORT_RESULT_LABEL,
  REPORT_RESULTS,
  REPORT_STATUSES,
  REPORT_TARGETS,
} from '../model';
import { toReportsParams, type ReportsSearch } from '../search';
import { ReportDrawer } from './detail/ReportDrawer';
import { ReportsTable } from './ReportsTable';

const routeApi = getRouteApi('/_admin/reports');

const text = {
  title: '신고 조회・처리',
  description: '신고된 번들, 댓글, 답글, 번치를 확인하고 숨김・삭제・기각 처리할 수 있어요.',
  tabs: '처리 상태',
  target: '대상 유형',
  reason: '신고사유',
  result: '처리 결과',
  searchLabel: '작성자 및 번치 이름 검색',
  searchPlaceholder: '작성자 및 번치 이름을 검색해주세요.',
  sort: '정렬',
  loading: '신고 목록을 불러오는 중',
} as const;

const ALL_ITEM = { value: 'all', label: '전체' };
const TARGET_ITEMS = [
  ALL_ITEM,
  ...REPORT_TARGETS.map((value) => ({ value, label: TARGET_LABEL[value] })),
];
const REASON_ITEMS = [
  ALL_ITEM,
  ...REPORT_REASONS.map((value) => ({ value, label: REPORT_REASON_LABEL[value] })),
];
const RESULT_ITEMS = [
  ALL_ITEM,
  ...REPORT_RESULTS.map((value) => ({ value, label: REPORT_RESULT_LABEL[value] })),
];
const SORT_ITEMS = [
  { value: 'latest', label: '최신순' },
  { value: 'oldest', label: '오래된순' },
];

const pick = <T extends string>(values: readonly T[], value: string | null): T | undefined =>
  values.find((item) => item === value);

/** 라벨이 위에 붙은 필터 Dropdown(Figma: 캡션 12 + Dropdown L) */
function LabeledFilter({
  label,
  items,
  value,
  onChange,
}: {
  label: string;
  items: { value: string; label: string }[];
  value: string;
  onChange: (_value: string | null) => void;
}) {
  const id = useId();
  return (
    <div className="gap-s2 flex flex-col">
      <span id={id} className="typography-caption-1-medium text-text-tertiary">
        {label}
      </span>
      <Dropdown
        aria-labelledby={id}
        items={items}
        value={value}
        onValueChange={onChange}
        className="w-46.5"
      />
    </div>
  );
}

/** 신고 조회 및 처리 화면(기능명세 9.3.1~9.3.3): 처리 상태 탭·필터·검색·정렬·표·페이지 */
export function ReportsScreen() {
  const search = routeApi.useSearch();
  const navigate = routeApi.useNavigate();
  // 한 페이지 행 수는 창 높이에 맞춰 계산, 재기 전에는 요청하지 않음(크기가 바뀌어 두 번 받지 않게)
  const tableRef = useRef<HTMLDivElement>(null);
  const fittedRows = useFittingRowCount(tableRef, MIN_ROWS_PER_PAGE);
  const params = toReportsParams(search, fittedRows ?? MIN_ROWS_PER_PAGE);
  const { data, isError, isPlaceholderData } = useQuery({
    ...reportsQueryOptions(params),
    enabled: fittedRows !== null,
  });
  const checkSearch = useReportSearchCheck();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  // 회원・번치 관리 신고 내역 카드에서 오면 그 신고 상세를 열고, 주소에서는 지움(열린 Drawer는 URL에 쓰지 않음)
  const [handledEntry, setHandledEntry] = useState<string | undefined>(undefined);
  // 주소에서 지워지면 다음 진입(같은 ID여도)을 다시 받음
  if (!search.report && handledEntry !== undefined) setHandledEntry(undefined);
  if (search.report && search.report !== handledEntry) {
    setHandledEntry(search.report);
    setSelectedId(search.report);
    setDrawerOpen(true);
  }
  useEffect(() => {
    if (!search.report) return;
    void navigate({ search: (prev) => ({ ...prev, report: undefined }), replace: true });
  }, [navigate, search.report]);
  // 처리로 연 행이 지금 탭 목록에서 빠지면 상세를 닫은 뒤 초점을 건수 요약으로
  const summaryRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (isError) toast(TEMPORARY_ERROR);
  }, [isError]);

  // 탭·필터·검색·정렬을 바꾸면 1페이지로, 나머지 조건은 유지(기능명세 9.3.1 상세 동작 4)
  const updateSearch = (patch: Partial<ReportsSearch>) =>
    void navigate({ search: (prev) => ({ ...prev, ...patch }) });

  // 창 크기가 바뀌어 행 수가 달라지면 보던 첫 행이 든 페이지로 옮겨 보던 위치 유지
  const previousRowsRef = useRef(fittedRows);
  useEffect(() => {
    const previous = previousRowsRef.current;
    previousRowsRef.current = fittedRows;
    if (previous === null || fittedRows === null || previous === fittedRows) return;
    const page = Math.floor(((params.page - 1) * previous) / fittedRows) + 1;
    if (page === params.page) return;
    void navigate({
      search: (prev) => ({ ...prev, page: page > 1 ? page : undefined }),
      replace: true,
    });
  }, [fittedRows, navigate, params.page]);

  // 범위를 넘는 페이지는 마지막 페이지로(받는 중에 보이는 이전 조건 목록의 페이지 수로는 판단하지 않음)
  const pageCount = isPlaceholderData ? undefined : data?.pageCount;
  useEffect(() => {
    if (pageCount === undefined || params.page <= pageCount) return;
    void navigate({
      search: (prev) => ({ ...prev, page: pageCount > 1 ? pageCount : undefined }),
      replace: true,
    });
  }, [navigate, pageCount, params.page]);

  // 0건 문구: 필터(대상 유형·신고 사유·처리 결과)가 걸려 있으면 필터 결과 없음, 아니면 탭별(기능명세 9.3.3 예외)
  const filtered = params.target !== 'all' || params.reason !== 'all' || params.result !== 'all';
  const emptyText = filtered ? EMPTY_FILTER_TEXT : { title: EMPTY_TAB_TEXT[params.tab] };

  return (
    <div className="gap-s12 flex flex-col">
      <PageHeader title={text.title} description={text.description} className="p-0" />
      <div className="gap-s16 flex flex-col">
        <TabList
          aria-label={text.tabs}
          value={params.tab}
          onValueChange={(value) => {
            const tab = pick(REPORT_STATUSES, value);
            if (!tab) return;
            // 탭을 바꾸면 처리 결과 필터는 전체로(기능명세 9.3.2 로직 3)
            updateSearch({
              tab: tab === 'received' ? undefined : tab,
              result: undefined,
              page: undefined,
            });
          }}
        >
          {REPORT_STATUSES.map((status) => (
            <Tab key={status} value={status} count={data?.tabCounts[status]}>
              {REPORT_STATUS_LABEL[status]}
            </Tab>
          ))}
        </TabList>
        <div className="gap-s10 flex flex-col">
          <div className="gap-s8 flex items-end">
            {/* Figma 필터 줄(8273:145469): Dropdown끼리 6, 필터 묶음·검색창 16, 라벨·Dropdown 4, 필터 줄·목록 20 */}
            <div className="gap-s3 flex">
              <LabeledFilter
                label={text.target}
                items={TARGET_ITEMS}
                value={params.target}
                onChange={(value) =>
                  updateSearch({ target: pick(REPORT_TARGETS, value), page: undefined })
                }
              />
              <LabeledFilter
                label={text.reason}
                items={REASON_ITEMS}
                value={params.reason}
                onChange={(value) =>
                  updateSearch({ reason: pick(REPORT_REASONS, value), page: undefined })
                }
              />
              {params.tab === 'actioned' ? (
                <LabeledFilter
                  label={text.result}
                  items={RESULT_ITEMS}
                  value={params.result}
                  onChange={(value) =>
                    updateSearch({ result: pick(REPORT_RESULTS, value), page: undefined })
                  }
                />
              ) : null}
            </div>
            <SearchForm
              label={text.searchLabel}
              placeholder={text.searchPlaceholder}
              // URL 검색어(뒤로 가기 포함)·탭·필터가 바뀌면 입력값·오류 문구를 URL 기준으로 다시 시작
              resetKey={`${search.q ?? ''}|${params.tab}|${params.target}|${params.reason}|${params.result}`}
              initialKeyword={search.q ?? ''}
              // 결과 유무는 모든 탭 합계 기준(회원 화면과 같음)
              checkResult={(keyword) => checkSearch({ ...params, q: keyword, page: 1 })}
              onSearch={(keyword) => updateSearch({ q: keyword, page: undefined })}
              // 반영한 검색어가 있을 때만 검색 전 조건으로(기능명세 9.3.2 상세 동작 7)
              onClear={() => {
                if (search.q) updateSearch({ q: undefined, page: undefined });
              }}
            />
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
                    {data ? (
                      `${data.total}개`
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
                  className="w-40"
                />
              </div>
              <div ref={tableRef}>
                <ReportsTable
                  rows={data?.items}
                  skeletonRows={params.size}
                  failed={isError}
                  emptyText={emptyText}
                  selectedId={drawerOpen ? selectedId : null}
                  onSelect={(row: ReportRow) => {
                    setSelectedId(row.id);
                    setDrawerOpen(true);
                  }}
                />
              </div>
            </div>
            {data && data.total > 0 ? (
              <Pagination
                page={Math.min(params.page, data.pageCount)}
                pageCount={data.pageCount}
                onPageChange={(page) => updateSearch({ page: page > 1 ? page : undefined })}
              />
            ) : null}
          </div>
        </div>
      </div>
      <ReportDrawer
        reportId={selectedId}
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
