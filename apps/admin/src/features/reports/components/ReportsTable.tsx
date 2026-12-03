import type { ReactNode } from 'react';
import { cn, ColorBadge, Skeleton } from '@app/design-system';
import { Table } from '@app/design-system/admin';
import type { ReportRow } from '@/api/reports/types';
import { ErrorRetry } from '@/components/common/ErrorRetry';
import { formatDateTimeParts } from '@/lib/format';
import {
  REPORT_REASON_LABEL,
  REPORT_STATUS_COLOR,
  REPORT_STATUS_LABEL,
  TARGET_LABEL,
} from '@/lib/reportLabels';
import { withdrawnAuthor } from '../lib/reportText';
import { ALERT_REPORT_COUNT } from '../model';

// Figma 신고 목록 표(8273:145383) 열 폭(간격 포함): 접수 일시 99 · 유형 64 · 미리보기 260 · 작성자 176 · 번치 172 · 신고 사유 164 · 신고 수 63 · 상태 52
// 합이 행 안쪽 폭 1050px(1440 화면 표 1096 - 테두리 2 - 본문 여백 28 - 행 여백 16)을 넘지 않게. 더 넓으면 글자 열 5개가 함께 늘어남
const COLUMNS =
  'minmax(99px,1fr) 64px minmax(260px,1fr) minmax(176px,1fr) minmax(172px,1fr) minmax(164px,1fr) 63px 52px';

/**
 * 작성자 칸: 작성자가 없는 번들·번치 신고는 「-」, 탈퇴한 작성자는 「탈퇴한 회원 {회원 ID}」
 * (기능명세 9.3.3 로직 5, 상세·신고 내역과 같게 통일 2026-12-03 사용자 결정)
 */
const authorText = (author: ReportRow['author']) => {
  if (author === null) return '-';
  if (author.nickname !== null) return author.nickname;
  return withdrawnAuthor(author.id);
};

const ChipHeader = ({ children, width }: { children: ReactNode; width: string }) => (
  <span className={cn('inline-block text-center', width)}>{children}</span>
);

export type ReportsTableProps = {
  rows: ReportRow[] | undefined;
  /** 처음 목록을 받지 못함(받은 목록이 없을 때만 스켈레톤 대신 안내) */
  failed?: boolean | undefined;
  /** 못 받았을 때 「다시 시도」(목록을 다시 받음) */
  onRetry?: (() => void) | undefined;
  /** 다시 받는 중 */
  retrying?: boolean | undefined;
  /** 0건일 때 문구(탭별 또는 필터 결과 없음) */
  emptyText: { title: string; description?: string | undefined };
  skeletonRows: number;
  selectedId: string | null;
  onSelect: (_row: ReportRow) => void;
};

/** 신고 목록 표(기능명세 9.3.3): 받는 중이면 행 자리 Skeleton, 못 받았거나 0건이면 안내 문구 */
export function ReportsTable({
  rows,
  failed = false,
  onRetry,
  retrying,
  emptyText,
  skeletonRows,
  selectedId,
  onSelect,
}: ReportsTableProps) {
  return (
    <Table.Root aria-label="신고 목록" columns={COLUMNS} columnGap="none">
      <Table.Header>
        <Table.HeaderCell>접수 일시</Table.HeaderCell>
        <Table.HeaderCell>
          <ChipHeader width="w-12">유형</ChipHeader>
        </Table.HeaderCell>
        <Table.HeaderCell>신고 대상 미리보기</Table.HeaderCell>
        <Table.HeaderCell>작성자</Table.HeaderCell>
        <Table.HeaderCell>번치</Table.HeaderCell>
        <Table.HeaderCell>신고 사유</Table.HeaderCell>
        <Table.HeaderCell>
          <span className="inline-block w-10.75 text-end">신고 수</span>
        </Table.HeaderCell>
        <Table.HeaderCell>
          <ChipHeader width="w-13">상태</ChipHeader>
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
                <Skeleton className="h-7 w-12" />
              </Table.Cell>
              <Table.Cell>
                <Skeleton className="h-5 w-48" />
              </Table.Cell>
              <Table.Cell>
                <Skeleton className="h-5 w-16" />
              </Table.Cell>
              <Table.Cell>
                <Skeleton className="h-5 w-20" />
              </Table.Cell>
              <Table.Cell>
                <Skeleton className="h-5 w-24" />
              </Table.Cell>
              <Table.Cell>
                <Skeleton className="ms-auto h-5 w-6" />
              </Table.Cell>
              <Table.Cell>
                <Skeleton className="h-7 w-13" />
              </Table.Cell>
            </Table.Row>
          ))}
        </Table.Body>
      ) : rows === undefined || rows.length === 0 ? (
        // 안내는 열 전체를 덮는 칸 하나(실패·0건 모두 명세 문구)
        <Table.Body>
          <Table.Row variant="text">
            <Table.Cell className="py-s16 gap-s2 col-span-full flex flex-col items-center text-center">
              {rows === undefined ? (
                // 화면 읽기에는 화면의 상태 영역이 알려 여기 글자는 읽히지 않게
                <ErrorRetry speech="hidden" onRetry={() => onRetry?.()} retrying={retrying} />
              ) : (
                <span className="typography-body-2-regular text-text-tertiary">
                  {emptyText.title}
                </span>
              )}
              {rows !== undefined && emptyText.description ? (
                <span className="typography-body-3-regular text-text-quaternary">
                  {emptyText.description}
                </span>
              ) : null}
            </Table.Cell>
          </Table.Row>
        </Table.Body>
      ) : (
        <Table.Body>
          {rows.map((row) => {
            const { date, time } = formatDateTimeParts(row.receivedAt);
            return (
              <Table.Row key={row.id} variant="text" selected={row.id === selectedId}>
                <Table.Cell>
                  <span className="gap-s3 flex whitespace-nowrap">
                    <span className="w-9">{date}</span>
                    <span>{time}</span>
                  </span>
                </Table.Cell>
                <Table.Cell>
                  <ColorBadge variant="weak" color="gray" className="w-12">
                    {TARGET_LABEL[row.target]}
                  </ColorBadge>
                </Table.Cell>
                <Table.Cell className="pe-s10">
                  <Table.RowButton
                    // 상세를 닫은 뒤 이 행으로 초점을 돌려줄 때 찾는 표시
                    data-row-id={row.id}
                    onClick={() => onSelect(row)}
                    className="typography-body-1-medium truncate"
                  >
                    {row.preview}
                  </Table.RowButton>
                </Table.Cell>
                <Table.Cell className="typography-body-2-medium pe-s10 truncate">
                  {authorText(row.author)}
                </Table.Cell>
                <Table.Cell className="typography-body-2-medium pe-s10 truncate">
                  {row.bunchName}
                </Table.Cell>
                <Table.Cell className="pe-s10 truncate">
                  {REPORT_REASON_LABEL[row.latestReason]}
                </Table.Cell>
                <Table.Cell>
                  <span
                    className={cn(
                      'typography-body-2-semibold inline-block w-10.75 text-end',
                      row.reportCount >= ALERT_REPORT_COUNT && 'text-system-fail-text',
                    )}
                  >
                    {row.reportCount}
                  </span>
                </Table.Cell>
                <Table.Cell>
                  <ColorBadge
                    variant="weak"
                    color={REPORT_STATUS_COLOR[row.status]}
                    className="w-13"
                  >
                    {REPORT_STATUS_LABEL[row.status]}
                  </ColorBadge>
                </Table.Cell>
              </Table.Row>
            );
          })}
        </Table.Body>
      )}
    </Table.Root>
  );
}
