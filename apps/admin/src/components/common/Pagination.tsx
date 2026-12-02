import { cn, LineChevronLeftSmallIcon, LineChevronRightSmallIcon } from '@app/design-system';
import { PageNumber } from '@app/design-system/admin';

const GROUP_SIZE = 4;

export type PaginationProps = {
  page: number;
  pageCount: number;
  onPageChange: (_page: number) => void;
  /** 묶음 이름(nav의 접근성 이름) */
  label?: string | undefined;
  className?: string | undefined;
};

const arrowClass = cn(
  'text-icon-secondary rounded-r2 flex size-4 cursor-pointer items-center justify-center',
  'focus-visible:outline-border-brand focus-visible:outline-2 focus-visible:outline-offset-2',
  'disabled:text-icon-disabled disabled:cursor-not-allowed',
);

/**
 * 관리 화면 목록의 페이지 번호(기능명세 9.3.1): 4개씩 한 묶음, 이전·다음은 묶음 단위로 옮기고 그 묶음 첫 페이지로
 * 마지막 묶음은 남은 번호만, 첫·마지막 묶음에서 이전·다음 Disabled
 */
export function Pagination({
  page,
  pageCount,
  onPageChange,
  label = '페이지',
  className,
}: PaginationProps) {
  const groupStart = Math.floor((page - 1) / GROUP_SIZE) * GROUP_SIZE + 1;
  const groupEnd = Math.min(groupStart + GROUP_SIZE - 1, pageCount);
  const pages = Array.from({ length: groupEnd - groupStart + 1 }, (_, index) => groupStart + index);

  return (
    <nav aria-label={label} className={cn('gap-s6 flex items-center', className)}>
      <button
        type="button"
        aria-label="이전 페이지 묶음"
        disabled={groupStart === 1}
        onClick={() => onPageChange(groupStart - GROUP_SIZE)}
        className={arrowClass}
      >
        <LineChevronLeftSmallIcon />
      </button>
      <ul className="gap-s2 flex items-center">
        {pages.map((number) => (
          <li key={number}>
            <PageNumber
              page={number}
              selected={number === page}
              onClick={() => onPageChange(number)}
            />
          </li>
        ))}
      </ul>
      <button
        type="button"
        aria-label="다음 페이지 묶음"
        disabled={groupEnd >= pageCount}
        onClick={() => onPageChange(groupStart + GROUP_SIZE)}
        className={arrowClass}
      >
        <LineChevronRightSmallIcon />
      </button>
    </nav>
  );
}
