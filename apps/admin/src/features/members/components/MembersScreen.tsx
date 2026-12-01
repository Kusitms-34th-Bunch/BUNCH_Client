import { PageHeader, toast } from '@app/design-system';
import { Dropdown, Tab, TabList } from '@app/design-system/admin';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { TEMPORARY_ERROR } from '@/lib/messages';
import { useFittingRowCount } from '../hooks/useFittingRowCount';
import {
  MIN_ROWS_PER_PAGE,
  REPORT_REASON_LABEL,
  REPORT_REASONS,
  REPORT_STATUS_LABEL,
  REPORT_STATUSES,
  type ReportReason,
  type ReportStatus,
} from '../model';
import { membersQueryOptions, useMemberSearchCheck } from '../queries/members';
import { toMembersParams, type MembersSearch } from '../search';
import { MemberDrawer } from './detail/MemberDrawer';
import { MemberSearchForm } from './MemberSearchForm';
import { MembersTable } from './MembersTable';
import { Pagination } from './Pagination';

const routeApi = getRouteApi('/_admin/members');

const text = {
  title: '회원 조회・정지',
  description: '닉네임으로 회원을 찾아 상태를 확인하고 조치해요.',
  tabs: '처리 상태',
  reason: '신고 사유',
  sort: '정렬',
  loading: '회원 목록을 불러오는 중',
} as const;

const REASON_ITEMS = [
  { value: 'all', label: '전체' },
  ...REPORT_REASONS.map((reason) => ({ value: reason, label: REPORT_REASON_LABEL[reason] })),
];
const SORT_ITEMS = [
  { value: 'latest', label: '최신순' },
  { value: 'oldest', label: '오래된순' },
];

const isReportStatus = (value: string): value is ReportStatus =>
  (REPORT_STATUSES as readonly string[]).includes(value);
const isReportReason = (value: string): value is ReportReason =>
  (REPORT_REASONS as readonly string[]).includes(value);

/** 회원 조회 및 정지 화면(기능명세 9.2.1~9.2.3): 탭·필터·검색·정렬·표·페이지, Row를 누르면 상세 Drawer */
export function MembersScreen() {
  const search = routeApi.useSearch();
  const navigate = routeApi.useNavigate();
  // 한 페이지 행 수는 창 높이에 맞춰 계산, 재기 전에는 요청하지 않음(크기가 바뀌어 두 번 받지 않게)
  const tableRef = useRef<HTMLDivElement>(null);
  const fittedRows = useFittingRowCount(tableRef, MIN_ROWS_PER_PAGE);
  const params = toMembersParams(search, fittedRows ?? MIN_ROWS_PER_PAGE);
  const { data, isError, isPlaceholderData } = useQuery({
    ...membersQueryOptions(params),
    enabled: fittedRows !== null,
  });
  const checkSearch = useMemberSearchCheck();

  // 탭을 바꾼 직후 이전 탭 목록이 보이는 동안 누른 행도 그 행의 처리 상태로 상세를 열게 행 기준으로 기억
  const [selected, setSelected] = useState<{ id: string; actioned: boolean } | null>(null);
  const selectedId = selected?.id ?? null;
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    if (isError) toast(TEMPORARY_ERROR);
  }, [isError]);

  // 탭·필터·검색·정렬을 바꾸면 1페이지로, 나머지 조건은 유지
  const updateSearch = (patch: Partial<MembersSearch>) =>
    void navigate({ search: (prev) => ({ ...prev, ...patch }) });

  // 창 크기가 바뀌어 행 수가 달라지면 보던 첫 회원이 든 페이지로 옮겨 보던 위치 유지
  const previousRowsRef = useRef(fittedRows);
  useEffect(() => {
    const previous = previousRowsRef.current;
    previousRowsRef.current = fittedRows;
    if (previous === null || fittedRows === null || previous === fittedRows) return;
    const firstIndex = (params.page - 1) * previous;
    const page = Math.floor(firstIndex / fittedRows) + 1;
    if (page === params.page) return;
    void navigate({
      search: (prev) => ({ ...prev, page: page > 1 ? page : undefined }),
      replace: true,
    });
  }, [fittedRows, navigate, params.page]);

  // 범위를 넘는 페이지(주소 직접 입력, 마지막 페이지의 회원이 빠짐)는 마지막 페이지로
  // 받는 중에 보이는 이전 조건 목록(다른 행 수 기준)의 페이지 수로는 판단하지 않음
  const pageCount = isPlaceholderData ? undefined : data?.pageCount;
  useEffect(() => {
    if (pageCount === undefined || params.page <= pageCount) return;
    void navigate({
      search: (prev) => ({ ...prev, page: pageCount > 1 ? pageCount : undefined }),
      replace: true,
    });
  }, [navigate, pageCount, params.page]);

  return (
    <div className="gap-s12 flex flex-col">
      <PageHeader title={text.title} description={text.description} className="p-0" />
      <div className="gap-s16 flex flex-col">
        <TabList
          aria-label={text.tabs}
          value={params.tab}
          onValueChange={(value) => {
            if (!isReportStatus(value)) return;
            updateSearch({ tab: value === 'received' ? undefined : value, page: undefined });
          }}
        >
          {REPORT_STATUSES.map((status) => (
            <Tab key={status} value={status} count={data?.tabCounts[status]}>
              {REPORT_STATUS_LABEL[status]}
            </Tab>
          ))}
        </TabList>
        <div className="gap-s10 flex flex-col">
          <div className="gap-s8 flex items-start">
            <Dropdown
              aria-label={text.reason}
              items={REASON_ITEMS}
              value={params.reason}
              onValueChange={(value) => {
                if (value === null) return;
                updateSearch({
                  reason: isReportReason(value) ? value : undefined,
                  page: undefined,
                });
              }}
              className="w-46.5"
            />
            <MemberSearchForm
              // URL 검색어(뒤로 가기 포함)·탭·사유가 바뀌면 입력값·오류 문구를 URL 기준으로 다시 시작
              resetKey={`${search.q ?? ''}|${params.tab}|${params.reason}`}
              initialKeyword={search.q ?? ''}
              // 결과 유무는 모든 탭 합계 기준(members.spec.md 「확인할 항목」)
              checkResult={(keyword) => checkSearch({ ...params, q: keyword, page: 1 })}
              onSearch={(keyword) => updateSearch({ q: keyword, page: undefined })}
              // 반영한 검색어가 있을 때만 검색 전 조건으로(검색하지 않은 입력을 지울 때는 보던 페이지 유지)
              onClear={() => {
                if (search.q) updateSearch({ q: undefined, page: undefined });
              }}
            />
          </div>
          <div className="gap-s12 flex flex-col items-center">
            <div className="gap-s6 flex w-full flex-col">
              <div className="flex items-center justify-between">
                {/* 조건을 바꿔 건수가 달라지면 읽힘 */}
                <p role="status" className="gap-s4 text-text-secondary flex items-center">
                  <span className="typography-body-3-semibold">전체</span>
                  <span className="typography-body-4-regular">
                    {data ? `${data.total}개` : <span className="sr-only">{text.loading}</span>}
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
                <MembersTable
                  rows={data?.items}
                  skeletonRows={params.size}
                  failed={isError}
                  selectedId={drawerOpen ? selectedId : null}
                  onSelect={(row) => {
                    setSelected({ id: row.id, actioned: row.status === 'actioned' });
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
      <MemberDrawer
        memberId={selectedId}
        actioned={selected?.actioned ?? false}
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
      />
    </div>
  );
}
