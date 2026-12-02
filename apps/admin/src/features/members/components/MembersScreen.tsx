import { PageHeader, toast } from '@app/design-system';
import { Dropdown, Tab, TabList } from '@app/design-system/admin';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import type { BunchRow } from '@/api/bunches';
import type { MemberRow } from '@/api/members';
import type { SuspensionStatus } from '@/api/types';
import { Pagination } from '@/components/common/Pagination';
import { SearchForm } from '@/components/common/SearchForm';
import { useFittingRowCount } from '@/hooks/common/useFittingRowCount';
import { TEMPORARY_ERROR } from '@/lib/messages';
import { WITHDRAWN_NAME } from '../lib/detailModel';
import {
  BUNCH_STATUS_COLOR,
  BUNCH_STATUS_LABEL,
  MEMBER_STATUS_COLOR,
  MEMBER_STATUS_LABEL,
  MIN_ROWS_PER_PAGE,
  SUSPENSION_TAB_LABEL,
  SUSPENSION_TABS,
  type SuspensionTab,
} from '../model';
import {
  bunchesQueryOptions,
  membersQueryOptions,
  suspensionCountsQueryOptions,
  useSuspensionSearchCheck,
} from '../queries/suspensions';
import { toSuspensionsView, type SuspensionsSearch } from '../search';
import { SuspensionDrawer, type SuspensionTarget } from './detail/SuspensionDrawer';
import { SuspensionTable, type SuspensionTableRow } from './SuspensionTable';

const routeApi = getRouteApi('/_admin/members');

const text = {
  title: '회원・번치 관리',
  description: '정지된 회원과 번치를 확인하고 이용 정지를 해제할 수 있어요.',
  tabs: '관리 대상',
  status: '정지 상태',
  sort: '정렬',
  loading: '목록을 불러오는 중',
} as const;

const SEARCH_TEXT: Record<SuspensionTab, { label: string; placeholder: string }> = {
  members: { label: '닉네임 검색', placeholder: '닉네임을 검색해주세요.' },
  bunches: { label: '번치 이름 검색', placeholder: '번치 이름을 검색해주세요.' },
};

// 기능명세 9.2.2: 전체 / 정지 중 / 해제됨, 처음에는 전체
const STATUS_ITEMS = [
  { value: 'all', label: '전체' },
  { value: 'suspended', label: '정지 중' },
  { value: 'released', label: '해제됨' },
];
const LATEST_ITEM = { value: 'latest', label: '최신순' };
// 해제 임박순은 정지 중에서만 보임(기능명세 9.2.3 로직 4)
const SORT_ITEMS: Record<SuspensionStatus, { value: string; label: string }[]> = {
  all: [LATEST_ITEM],
  suspended: [LATEST_ITEM, { value: 'releaseSoon', label: '해제 임박순' }],
  released: [LATEST_ITEM],
};

const bunchLabel = (names: string[]) => {
  const [first] = names;
  if (first === undefined) return '-';
  return names.length > 1 ? `${first} 외 ${names.length - 1}` : first;
};

const memberTableRow = (row: MemberRow): SuspensionTableRow => ({
  id: row.id,
  // 해제 뒤 탈퇴한 회원은 「탈퇴한 회원」 + 회원 ID(기능명세 9.2.3 예외)
  title: row.nickname ?? `${WITHDRAWN_NAME} ${row.id}`,
  secondary: bunchLabel(row.bunchNames),
  badge: {
    label: MEMBER_STATUS_LABEL[row.memberStatus],
    color: MEMBER_STATUS_COLOR[row.memberStatus],
  },
  suspension: row.suspension,
  releasedAt: row.releasedAt,
});

const bunchTableRow = (row: BunchRow): SuspensionTableRow => ({
  id: row.id,
  title: row.name,
  secondary: row.adminNickname,
  badge: { label: BUNCH_STATUS_LABEL[row.bunchStatus], color: BUNCH_STATUS_COLOR[row.bunchStatus] },
  suspension: row.suspension,
  releasedAt: row.releasedAt,
});

const isTab = (value: string): value is SuspensionTab =>
  (SUSPENSION_TABS as readonly string[]).includes(value);

/** 회원・번치 관리 화면(화면설계서 6-1·6-4): 탭·상태 필터·검색·정렬·표·페이지, Row를 누르면 상세 Drawer */
export function MembersScreen() {
  const search = routeApi.useSearch();
  const navigate = routeApi.useNavigate();
  // 한 페이지 행 수는 창 높이에 맞춰 계산, 재기 전에는 요청하지 않음(크기가 바뀌어 두 번 받지 않게)
  const tableRef = useRef<HTMLDivElement>(null);
  // 해제로 연 행이 목록에서 빠지면 상세를 닫은 뒤 초점을 건수 요약으로
  const summaryRef = useRef<HTMLParagraphElement>(null);
  const fittedRows = useFittingRowCount(tableRef, MIN_ROWS_PER_PAGE);
  const { tab, params } = toSuspensionsView(search, fittedRows ?? MIN_ROWS_PER_PAGE);
  const enabled = fittedRows !== null;
  const membersQuery = useQuery({
    ...membersQueryOptions(params),
    enabled: enabled && tab === 'members',
  });
  const bunchesQuery = useQuery({
    ...bunchesQueryOptions(params),
    enabled: enabled && tab === 'bunches',
  });
  const { data, isError, isPlaceholderData } = tab === 'members' ? membersQuery : bunchesQuery;
  const { data: counts } = useQuery(suspensionCountsQueryOptions(params.status));
  const checkSearch = useSuspensionSearchCheck();

  const [selected, setSelected] = useState<SuspensionTarget | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  // 신고 상세 누적 신고(「외 N건 더보기」)에서 오면 그 상세(신고 내역부터)를 열고, 주소에서는 지움(열린 Drawer는 URL에 쓰지 않음)
  const [handledEntry, setHandledEntry] = useState<string | undefined>(undefined);
  // 주소에서 지워지면 다음 진입(같은 ID여도)을 다시 받음
  if (!search.open && handledEntry !== undefined) setHandledEntry(undefined);
  if (search.open && search.open !== handledEntry) {
    setHandledEntry(search.open);
    setSelected({ tab, id: search.open, view: search.view });
    setDrawerOpen(true);
  }
  useEffect(() => {
    if (!search.open) return;
    void navigate({
      search: (prev) => ({ ...prev, open: undefined, view: undefined }),
      replace: true,
    });
  }, [navigate, search.open]);

  useEffect(() => {
    if (isError) toast(TEMPORARY_ERROR);
  }, [isError]);

  // 탭·필터·검색·정렬을 바꾸면 1페이지로, 나머지 조건은 유지
  const updateSearch = (patch: Partial<SuspensionsSearch>) =>
    void navigate({ search: (prev) => ({ ...prev, ...patch }) });

  // 창 크기가 바뀌어 행 수가 달라지면 보던 첫 행이 든 페이지로 옮겨 보던 위치 유지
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

  // 범위를 넘는 페이지(주소 직접 입력, 마지막 페이지의 행이 빠짐)는 마지막 페이지로
  // 받는 중에 보이는 이전 조건 목록(다른 행 수 기준)의 페이지 수로는 판단하지 않음
  const pageCount = isPlaceholderData ? undefined : data?.pageCount;
  useEffect(() => {
    if (pageCount === undefined || params.page <= pageCount) return;
    void navigate({
      search: (prev) => ({ ...prev, page: pageCount > 1 ? pageCount : undefined }),
      replace: true,
    });
  }, [navigate, pageCount, params.page]);

  // 탭을 바꾼 직후에는 다른 탭 목록이 아직 없어 Skeleton
  const rows =
    tab === 'members'
      ? membersQuery.data?.items.map(memberTableRow)
      : bunchesQuery.data?.items.map(bunchTableRow);

  return (
    <div className="gap-s12 flex flex-col">
      <PageHeader title={text.title} description={text.description} className="p-0" />
      <div className="gap-s16 flex flex-col">
        <TabList
          aria-label={text.tabs}
          value={tab}
          onValueChange={(value) => {
            if (!isTab(value)) return;
            // 탭을 바꾸면 상태는 전체로, 검색어는 비우고 1페이지로(기능명세 9.2.1 상세 동작 5)
            updateSearch({
              tab: value === 'members' ? undefined : value,
              status: undefined,
              sort: undefined,
              q: undefined,
              page: undefined,
            });
          }}
        >
          {SUSPENSION_TABS.map((item) => (
            <Tab key={item} value={item} count={counts?.[item]}>
              {SUSPENSION_TAB_LABEL[item]}
            </Tab>
          ))}
        </TabList>
        <div className="gap-s10 flex flex-col">
          <div className="gap-s8 flex items-start">
            <Dropdown
              aria-label={text.status}
              items={STATUS_ITEMS}
              value={params.status}
              onValueChange={(value) =>
                updateSearch({
                  status: value === 'suspended' || value === 'released' ? value : undefined,
                  // 해제 임박순은 정지 중에서만 쓰므로 다른 상태로 바꾸면 최신순으로
                  sort: value === 'suspended' ? search.sort : undefined,
                  page: undefined,
                })
              }
              className="w-46.5"
            />
            <SearchForm
              label={SEARCH_TEXT[tab].label}
              placeholder={SEARCH_TEXT[tab].placeholder}
              // URL 검색어(뒤로 가기 포함)·탭·상태가 바뀌면 입력값·오류 문구를 URL 기준으로 다시 시작
              resetKey={`${search.q ?? ''}|${tab}|${params.status}`}
              initialKeyword={search.q ?? ''}
              checkResult={(keyword) => {
                const next = { ...params, q: keyword, page: 1 };
                return tab === 'members' ? checkSearch.members(next) : checkSearch.bunches(next);
              }}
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
                      // 못 받았으면 「불러오는 중」 대신 오류를 읽힘
                      <span className="sr-only">{isError ? TEMPORARY_ERROR : text.loading}</span>
                    )}
                  </span>
                </p>
                <Dropdown
                  aria-label={text.sort}
                  size="sm"
                  items={SORT_ITEMS[params.status]}
                  value={params.sort}
                  onValueChange={(value) =>
                    updateSearch({
                      sort: value === 'releaseSoon' ? 'releaseSoon' : undefined,
                      page: undefined,
                    })
                  }
                  className="w-40"
                />
              </div>
              <div ref={tableRef}>
                <SuspensionTable
                  tab={tab}
                  status={params.status}
                  rows={rows}
                  skeletonRows={params.size}
                  failed={isError}
                  selectedId={drawerOpen && selected?.tab === tab ? selected.id : null}
                  onSelect={(id) => {
                    setSelected({ tab, id });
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
      <SuspensionDrawer
        target={selected}
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        finalFocus={() =>
          (selected &&
            tableRef.current?.querySelector<HTMLElement>(`[data-row-id="${selected.id}"]`)) ??
          summaryRef.current
        }
      />
    </div>
  );
}
