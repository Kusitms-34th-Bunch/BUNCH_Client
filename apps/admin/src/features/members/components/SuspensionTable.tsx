import type { ReactNode } from 'react';
import { ColorBadge, Skeleton, type ColorBadgeColor } from '@app/design-system';
import { Table } from '@app/design-system/admin';
import type { Suspension, SuspensionStatus } from '@/api/types';
import { ErrorRetry } from '@/components/common/ErrorRetry';
import { formatDateTimeParts } from '@/lib/format';
import { REPORT_REASON_LABEL, type SuspensionTab } from '../model';

// Figma 회원・번치 관리 표(9715:43554) 열 폭(간격 포함): 정지 일시 173 · 닉네임 184 · 소속번치 199 · 가입 상태 151 · 정지 사유 199 · 정지 기간 72 · 해제 예정 72
// 합이 행 안쪽 폭 1050px(1440 화면 표 1096 - 테두리 2 - 본문 여백 28 - 행 여백 16)을 넘으면 마지막 열이 행 밖으로 나가 hover 배경보다 삐져나옴
// 마지막 열은 「영구정지」 배지가 글꼴에 따라 65px보다 넓어질 수 있어 72px에 오른쪽 정렬. 더 넓은 화면에서는 글자 열 4개가 함께 늘어남
const COLUMNS =
  'minmax(173px,1fr) minmax(184px,1fr) minmax(199px,1fr) 151px minmax(199px,1fr) 72px 72px';

/** 표 한 줄에 그릴 값(회원·번치 행을 같은 모양으로 바꾼 것) */
export type SuspensionTableRow = {
  id: string;
  /** 닉네임 또는 번치명 */
  title: string;
  /** 소속 번치 또는 관리자 */
  secondary: string;
  badge: { label: string; color: ColorBadgeColor };
  suspension: Suspension;
  releasedAt: string | null;
};

const HEADERS: Record<SuspensionTab, { title: string; secondary: string; badge: string }> = {
  members: { title: '닉네임', secondary: '소속번치', badge: '가입 상태' },
  bunches: { title: '번치명', secondary: '관리자', badge: '번치 상태' },
};

const ChipHeader = ({ children }: { children: ReactNode }) => (
  <span className="inline-block w-13 text-center">{children}</span>
);

// 0건 문구(기능명세 9.2.3·9.2.7 예외)
const EMPTY_TEXT: Record<SuspensionTab, Record<SuspensionStatus, string>> = {
  members: {
    all: '이용 정지 이력이 있는 회원이 없어요.',
    suspended: '지금 정지 중인 회원이 없어요.',
    released: '정지가 해제된 회원이 없어요.',
  },
  bunches: {
    all: '이용 정지 이력이 있는 번치가 없어요.',
    suspended: '지금 정지 중인 번치가 없어요.',
    released: '정지가 해제된 번치가 없어요.',
  },
};

/**
 * 마지막 열(기능명세 9.2.3 상세 동작 5): 정지 중이면 종료일(영구는 분홍 「영구정지」)
 * 해제된 행은 「해제됨」 필터에서 해제일, 「전체」 필터에서 「MM.DD 해제」
 */
const EndBadge = ({ row, status }: { row: SuspensionTableRow; status: SuspensionStatus }) => {
  if (row.releasedAt !== null) {
    const date = formatDateTimeParts(row.releasedAt).date;
    return (
      <ColorBadge variant="weak" color="gray" className="min-w-16.25">
        {status === 'released' ? date : `${date} 해제`}
      </ColorBadge>
    );
  }
  if (row.suspension.endAt === null) {
    return (
      <ColorBadge variant="weak" color="pink" className="min-w-16.25">
        영구정지
      </ColorBadge>
    );
  }
  const date = formatDateTimeParts(row.suspension.endAt).date;
  return (
    <ColorBadge variant="weak" color="gray" className="min-w-16.25">
      {date}
    </ColorBadge>
  );
};

export type SuspensionTableProps = {
  tab: SuspensionTab;
  /** 상태 필터: 해제됨이면 마지막 열 제목이 「해제일」, 0건 문구도 상태별 */
  status: SuspensionStatus;
  rows: SuspensionTableRow[] | undefined;
  /** 처음 목록을 받지 못함(받은 목록이 없을 때만 스켈레톤 대신 안내) */
  failed?: boolean | undefined;
  /** 못 받았을 때 「다시 시도」(목록을 다시 받음) */
  onRetry?: (() => void) | undefined;
  /** 다시 받는 중 */
  retrying?: boolean | undefined;
  /** 받는 중 Skeleton 행 수(한 페이지 행 수와 같게) */
  skeletonRows: number;
  selectedId: string | null;
  onSelect: (_id: string) => void;
};

/** 회원・번치 관리 표(화면설계서 6-1·6-4): 받는 중이면 행 자리 Skeleton, 못 받았거나 0건이면 안내 문구 */
export function SuspensionTable({
  tab,
  status,
  rows,
  failed = false,
  onRetry,
  retrying,
  skeletonRows,
  selectedId,
  onSelect,
}: SuspensionTableProps) {
  const headers = HEADERS[tab];
  return (
    <Table.Root
      aria-label={tab === 'members' ? '정지 회원 목록' : '정지 번치 목록'}
      columns={COLUMNS}
      columnGap="none"
    >
      <Table.Header>
        <Table.HeaderCell>정지 일시</Table.HeaderCell>
        <Table.HeaderCell>{headers.title}</Table.HeaderCell>
        <Table.HeaderCell>{headers.secondary}</Table.HeaderCell>
        <Table.HeaderCell>
          <ChipHeader>{headers.badge}</ChipHeader>
        </Table.HeaderCell>
        <Table.HeaderCell>정지 사유</Table.HeaderCell>
        <Table.HeaderCell>
          <span className="inline-block w-13 text-end">정지 기간</span>
        </Table.HeaderCell>
        <Table.HeaderCell className="flex justify-end">
          <span className="inline-block w-16.25 text-center whitespace-nowrap">
            {status === 'released' ? '해제일' : '해제 예정'}
          </span>
        </Table.HeaderCell>
      </Table.Header>
      {rows === undefined && !failed ? (
        <Table.Body>
          {Array.from({ length: skeletonRows }, (_, index) => (
            <Table.Row key={index} variant="text">
              <Table.Cell>
                <Skeleton className="h-5 w-21" />
              </Table.Cell>
              <Table.Cell>
                <Skeleton className="h-5 w-20" />
              </Table.Cell>
              <Table.Cell>
                <Skeleton className="h-5 w-24" />
              </Table.Cell>
              <Table.Cell>
                <Skeleton className="h-7 w-13" />
              </Table.Cell>
              <Table.Cell>
                <Skeleton className="h-5 w-24" />
              </Table.Cell>
              <Table.Cell>
                <Skeleton className="h-5 w-10" />
              </Table.Cell>
              <Table.Cell className="flex justify-end">
                <Skeleton className="h-7 w-16.25" />
              </Table.Cell>
            </Table.Row>
          ))}
        </Table.Body>
      ) : rows === undefined || rows.length === 0 ? (
        // 안내는 열 전체를 덮는 칸 하나. 실패·0건 모두 명세 문구
        <Table.Body>
          <Table.Row variant="text">
            <Table.Cell className="typography-body-2-regular text-text-tertiary py-s16 col-span-full text-center">
              {rows === undefined ? (
                // 화면 읽기에는 화면의 상태 영역이 알려 여기 글자는 읽히지 않게
                <ErrorRetry speech="hidden" onRetry={() => onRetry?.()} retrying={retrying} />
              ) : (
                EMPTY_TEXT[tab][status]
              )}
            </Table.Cell>
          </Table.Row>
        </Table.Body>
      ) : (
        <Table.Body>
          {rows.map((row) => {
            const { date, time } = formatDateTimeParts(row.suspension.startAt);
            return (
              <Table.Row key={row.id} variant="text" selected={row.id === selectedId}>
                <Table.Cell>
                  <span className="gap-s3 flex whitespace-nowrap">
                    <span className="w-9">{date}</span>
                    <span>{time}</span>
                  </span>
                </Table.Cell>
                <Table.Cell className="pe-s10">
                  <Table.RowButton
                    // 상세를 닫은 뒤 이 행으로 초점을 돌려줄 때 찾는 표시
                    data-row-id={row.id}
                    onClick={() => onSelect(row.id)}
                    className="typography-body-1-semi-bold truncate"
                  >
                    {row.title}
                  </Table.RowButton>
                </Table.Cell>
                <Table.Cell className="typography-body-2-medium pe-s10 truncate">
                  {row.secondary}
                </Table.Cell>
                <Table.Cell>
                  <ColorBadge variant="weak" color={row.badge.color} className="w-13">
                    {row.badge.label}
                  </ColorBadge>
                </Table.Cell>
                <Table.Cell className="pe-s10 truncate">
                  {row.suspension.reason ? REPORT_REASON_LABEL[row.suspension.reason] : '-'}
                </Table.Cell>
                <Table.Cell>
                  <span className="typography-body-2-semibold inline-block w-13 text-end">
                    {row.suspension.days === null ? '영구' : `${row.suspension.days}일`}
                  </span>
                </Table.Cell>
                <Table.Cell className="flex justify-end">
                  <EndBadge row={row} status={status} />
                </Table.Cell>
              </Table.Row>
            );
          })}
        </Table.Body>
      )}
    </Table.Root>
  );
}
