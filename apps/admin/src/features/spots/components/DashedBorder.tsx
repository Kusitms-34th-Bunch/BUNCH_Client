/**
 * 점선 테두리(Figma 상세 성과 카드 8377:126279·등록 사진 영역 8377:126834: 1px `border-primary`, 점 4·간격 4, radius 8)
 * CSS `border-dashed`는 브라우저가 점 길이를 정해 Figma와 달라 SVG 점선으로 그림. 색은 토큰(currentColor)
 */
export const DashedBorder = () => (
  <svg
    aria-hidden="true"
    className="text-border-primary pointer-events-none absolute inset-0 size-full overflow-visible"
  >
    <rect
      x="0.5"
      y="0.5"
      rx="7.5"
      fill="none"
      stroke="currentColor"
      strokeDasharray="4 4"
      style={{ width: 'calc(100% - 1px)', height: 'calc(100% - 1px)' }}
    />
  </svg>
);
