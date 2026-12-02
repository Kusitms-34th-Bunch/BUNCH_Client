import type { ReactNode } from 'react';
import { ColorBadge, Skeleton } from '@app/design-system';
import { Table } from '@app/design-system/admin';
import type { SpotRow } from '@/api/spots/types';
import { TEMPORARY_ERROR } from '@/lib/messages';
import { periodParts } from '../lib/spotText';
import { SPOT_STATUS_COLOR, SPOT_TAB_LABEL } from '../model';

// Figma 번치 스팟 목록 표(8377:126100) 열 폭: 장소 300 · 위치 320 · 노출 기간 86 · 상태 72 · 콕 28 · 숨김 28, 열 간격 20
// 상태와 콕 사이 빈 폭(1440 화면 행 안쪽 1050px 기준 96px)은 콕 열이 맡고 콕은 그 열 오른쪽 끝 28px 칸에 둠
const COLUMNS = '300px 320px 86px 72px 1fr 28px';

const CountBox = ({ children }: { children: ReactNode }) => (
  <span className="inline-block w-7">{children}</span>
);

/** 값이 없는 칸의 「-」(기능명세 9.4.4 상세 동작 3). 화면 읽기에는 「없음」으로 */
const Empty = () => (
  <>
    <span aria-hidden="true">-</span>
    <span className="sr-only">없음</span>
  </>
);

const countText = (value: number | null) => (value === null ? <Empty /> : String(value));

const Thumbnail = ({ src }: { src: string | null }) => (
  <span className="rounded-r2 bg-surface-tertiary size-12 shrink-0 overflow-hidden">
    {src ? <img src={src} alt="" className="size-full object-cover" /> : null}
  </span>
);

export type SpotsTableProps = {
  rows: SpotRow[] | undefined;
  /** 처음 목록을 받지 못함(받은 목록이 없을 때만 스켈레톤 대신 안내) */
  failed?: boolean | undefined;
  emptyText: { title: string; description?: string | undefined };
  skeletonRows: number;
  selectedId: string | null;
  onSelect: (_row: SpotRow) => void;
};

/**
 * 번치 스팟 목록 표(기능명세 9.4.4): 받는 중이면 행 자리 Skeleton, 못 받았거나 0건이면 안내 문구
 * 임시 저장 행은 등록 화면으로 이어 쓰는 행이라 상세를 열지 않음(등록 화면 연결은 #682)
 */
export function SpotsTable({
  rows,
  failed = false,
  emptyText,
  skeletonRows,
  selectedId,
  onSelect,
}: SpotsTableProps) {
  return (
    <Table.Root aria-label="번치 스팟 목록" columns={COLUMNS}>
      <Table.Header>
        <Table.HeaderCell>장소</Table.HeaderCell>
        <Table.HeaderCell>위치</Table.HeaderCell>
        <Table.HeaderCell>노출 기간</Table.HeaderCell>
        <Table.HeaderCell>상태</Table.HeaderCell>
        <Table.HeaderCell align="end">
          <CountBox>콕</CountBox>
        </Table.HeaderCell>
        <Table.HeaderCell>숨김</Table.HeaderCell>
      </Table.Header>
      {rows === undefined && !failed ? (
        <Table.Body>
          {Array.from({ length: skeletonRows }, (_, index) => (
            <Table.Row key={index}>
              <Table.Cell className="gap-s4 flex items-center">
                <Skeleton className="rounded-r2 size-12 shrink-0" />
                <span className="gap-s1 flex flex-col">
                  <Skeleton className="h-5 w-32" />
                  <Skeleton className="h-4 w-24" />
                </span>
              </Table.Cell>
              <Table.Cell>
                <Skeleton className="h-5 w-36" />
              </Table.Cell>
              <Table.Cell>
                <Skeleton className="h-5 w-21" />
              </Table.Cell>
              <Table.Cell>
                <Skeleton className="h-7 w-16.25" />
              </Table.Cell>
              <Table.Cell align="end">
                <Skeleton className="h-5 w-7" />
              </Table.Cell>
              <Table.Cell>
                <Skeleton className="ms-auto h-5 w-6" />
              </Table.Cell>
            </Table.Row>
          ))}
        </Table.Body>
      ) : rows === undefined || rows.length === 0 ? (
        // 안내는 열 전체를 덮는 칸 하나(실패·0건 모두 명세 문구)
        <Table.Body>
          <Table.Row variant="text">
            <Table.Cell className="py-s16 gap-s2 col-span-full flex flex-col items-center text-center">
              <span className="typography-body-2-regular text-text-tertiary">
                {rows === undefined ? TEMPORARY_ERROR : emptyText.title}
              </span>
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
            const period = periodParts(row.startAt, row.endAt);
            const opensDetail = row.status !== 'draft';
            return (
              <Table.Row key={row.id} selected={row.id === selectedId}>
                <Table.Cell className="gap-s4 flex min-w-0 items-center">
                  <Thumbnail src={row.thumbnailUrl} />
                  <span className="gap-s1 flex min-w-0 flex-col">
                    {opensDetail ? (
                      <Table.RowButton
                        // 상세를 닫은 뒤 이 행으로 초점을 돌려줄 때 찾는 표시
                        data-row-id={row.id}
                        onClick={() => onSelect(row)}
                        className="typography-body-1-semi-bold truncate"
                      >
                        {row.name}
                      </Table.RowButton>
                    ) : (
                      // 상세가 없는 행이라 잘린 이름 전체를 title로
                      <span title={row.name} className="typography-body-1-semi-bold truncate">
                        {row.name}
                      </span>
                    )}
                    <span
                      title={opensDetail ? undefined : row.intro}
                      className="typography-body-4-regular text-text-tertiary truncate"
                    >
                      {row.intro}
                    </span>
                  </span>
                </Table.Cell>
                <Table.Cell className="truncate">
                  <span title={opensDetail ? undefined : row.locationGuide}>
                    {row.locationGuide}
                  </span>
                </Table.Cell>
                <Table.Cell>
                  {period ? (
                    <span className="gap-s2 typography-body-2-medium flex whitespace-nowrap">
                      <span className="w-9">{period.start}</span>
                      <span className="text-text-quaternary typography-body-2-regular">-</span>
                      <span className="w-9">{period.end}</span>
                    </span>
                  ) : (
                    <span className="text-text-quaternary block text-center">
                      <Empty />
                    </span>
                  )}
                </Table.Cell>
                <Table.Cell>
                  <ColorBadge
                    variant="weak"
                    color={SPOT_STATUS_COLOR[row.status]}
                    className="w-16.25"
                  >
                    {SPOT_TAB_LABEL[row.status]}
                  </ColorBadge>
                </Table.Cell>
                <Table.Cell align="end" className="typography-body-2-medium">
                  <CountBox>{countText(row.pickCount)}</CountBox>
                </Table.Cell>
                <Table.Cell align="end" className="typography-body-2-medium">
                  {countText(row.hiddenCount)}
                </Table.Cell>
              </Table.Row>
            );
          })}
        </Table.Body>
      )}
    </Table.Root>
  );
}
