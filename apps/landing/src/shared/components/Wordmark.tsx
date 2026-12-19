import type { SVGProps } from 'react';
import { WORDMARK_COLUMNS, WORDMARK_MODULES, WORDMARK_ROWS } from '../constants/wordmark';

/** 조각 사이 틈이 없는 한 장짜리 bunch 로고. 색은 글자색을 따름 */
export function Wordmark({ className = '', ...props }: Omit<SVGProps<SVGSVGElement>, 'children'>) {
  return (
    <svg
      viewBox={`0 0 ${WORDMARK_COLUMNS} ${WORDMARK_ROWS}`}
      shapeRendering="crispEdges"
      className={`fill-current ${className}`}
      {...props}
    >
      {WORDMARK_MODULES.map(({ column, row }) => (
        <rect key={`${column}-${row}`} x={column} y={row} width={1.02} height={1.02} />
      ))}
    </svg>
  );
}
