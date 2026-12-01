import type { ReactNode } from 'react';
import { cn, ColorBadge, Skeleton } from '@app/design-system';
import { Table } from '@app/design-system/admin';
import { TEMPORARY_ERROR } from '@/lib/messages';
import { formatDateTimeParts } from '../lib/format';
import {
  MEMBER_STATUS_COLOR,
  MEMBER_STATUS_LABEL,
  REPORT_REASON_LABEL,
  REPORT_STATUS_COLOR,
  REPORT_STATUS_LABEL,
  type MemberRow,
} from '../model';

// Figma 회원 표(8273:147324) 열 폭(간격 포함): 접수 일시 191 · 닉네임 184 · 소속번치 199 · 가입 상태 162 · 신고 사유 199 · 신고 수 63 · 상태 52
// 1440 화면(표 1096px)에서 이 폭 그대로, 더 넓으면 글자 열 4개(일시·닉네임·소속번치·신고 사유)가 좁은 열부터 같은 폭까지 늘어난 뒤 함께 늘어남
const COLUMNS =
  'minmax(191px,1fr) minmax(184px,1fr) minmax(199px,1fr) 162px minmax(199px,1fr) 63px 52px';
/** 신고 수를 빨간 글씨로 강조하는 기준(9.2.3) */
const ALERT_REPORT_COUNT = 3;

const ChipHeader = ({ children }: { children: ReactNode }) => (
  <span className="inline-block w-13 text-center">{children}</span>
);

const bunchLabel = (names: string[]) => {
  const [first] = names;
  if (first === undefined) return '-';
  return names.length > 1 ? `${first} 외 ${names.length - 1}` : first;
};

export type MembersTableProps = {
  rows: MemberRow[] | undefined;
  /** 처음 목록을 받지 못함(받은 목록이 없을 때만 스켈레톤 대신 안내) */
  failed?: boolean | undefined;
  /** 받는 중 Skeleton 행 수(한 페이지 행 수와 같게) */
  skeletonRows: number;
  selectedId: string | null;
  /** 누른 행(이전 조건 목록이 보이는 중에도 그 행의 처리 상태로 상세를 열게 행째 넘김) */
  onSelect: (_row: MemberRow) => void;
};

/** 회원 목록 표(기능명세 9.2.3): 받는 중이면 행 자리 Skeleton, 못 받았거나 0건이면 안내 문구 */
export function MembersTable({
  rows,
  failed = false,
  skeletonRows,
  selectedId,
  onSelect,
}: MembersTableProps) {
  const header = (
    <Table.Header>
      <Table.HeaderCell>접수 일시</Table.HeaderCell>
      <Table.HeaderCell>닉네임</Table.HeaderCell>
      <Table.HeaderCell>소속번치</Table.HeaderCell>
      <Table.HeaderCell>
        <ChipHeader>가입 상태</ChipHeader>
      </Table.HeaderCell>
      <Table.HeaderCell>신고 사유</Table.HeaderCell>
      <Table.HeaderCell>신고 수</Table.HeaderCell>
      <Table.HeaderCell>
        <ChipHeader>상태</ChipHeader>
      </Table.HeaderCell>
    </Table.Header>
  );

  return (
    <Table.Root aria-label="회원 신고 목록" columns={COLUMNS} columnGap="none">
      {header}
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
              <Table.Cell>
                <Skeleton className="h-7 w-13" />
              </Table.Cell>
            </Table.Row>
          ))}
        </Table.Body>
      ) : rows === undefined || rows.length === 0 ? (
        // 안내는 열 전체를 덮는 칸 하나. 실패는 명세 문구, 0건 문구는 디자인·명세가 없어 임시
        <Table.Body>
          <Table.Row variant="text">
            <Table.Cell className="typography-body-2-regular text-text-tertiary py-s16 col-span-full text-center">
              {rows === undefined ? TEMPORARY_ERROR : '표시할 회원이 없어요.'}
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
                <Table.Cell className="pe-s10">
                  <Table.RowButton
                    onClick={() => onSelect(row)}
                    className="typography-body-1-semi-bold truncate"
                  >
                    {row.nickname}
                  </Table.RowButton>
                </Table.Cell>
                <Table.Cell className="typography-body-2-medium pe-s10 truncate">
                  {bunchLabel(row.bunchNames)}
                </Table.Cell>
                <Table.Cell>
                  <ColorBadge
                    variant="weak"
                    color={MEMBER_STATUS_COLOR[row.memberStatus]}
                    className="w-13"
                  >
                    {MEMBER_STATUS_LABEL[row.memberStatus]}
                  </ColorBadge>
                </Table.Cell>
                <Table.Cell className="pe-s10 truncate">
                  {REPORT_REASON_LABEL[row.latestReason]}
                </Table.Cell>
                <Table.Cell>
                  <span
                    className={cn(
                      'gap-s1 flex whitespace-nowrap',
                      row.reportCount >= ALERT_REPORT_COUNT && 'text-system-fail-text',
                    )}
                  >
                    <span className="typography-body-2-semibold w-7 text-end">
                      {row.reportCount}
                    </span>
                    <span className="typography-body-2-medium">건</span>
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
