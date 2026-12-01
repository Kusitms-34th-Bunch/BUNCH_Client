import { cn } from '@app/design-system';
import wordmark from '@/assets/images/logo/wordmark-dark.svg';

// Figma 크기: 사이드바는 98×28 틀 안 워드마크 89×22, 로그인 카드는 워드마크 128×32
const SIZES = {
  sm: { box: 'h-7 w-24.5 justify-center', width: 89, height: 22 },
  lg: { box: '', width: 128, height: 32 },
} as const;

export type AdminLogoProps = {
  size: keyof typeof SIZES;
  className?: string | undefined;
};

/** BUNCH 워드마크 + ADMIN 표시(사이드바·로그인 카드). 워드마크 이미지 이름이 「BUNCH」, 옆 글자가 「ADMIN」으로 이어 읽힘 */
export function AdminLogo({ size, className }: AdminLogoProps) {
  const { box, width, height } = SIZES[size];
  return (
    <span className={cn('gap-s4 flex items-end', size === 'sm' && 'items-center', className)}>
      <span className={cn('flex items-center', box)}>
        <img src={wordmark} alt="BUNCH" width={width} height={height} />
      </span>
      <span className="bg-surface-inversed text-text-inversed typography-caption-1-medium rounded-r2 px-padding-p2 py-padding-p1">
        ADMIN
      </span>
    </span>
  );
}
