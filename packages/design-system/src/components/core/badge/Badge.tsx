import type { ComponentProps } from 'react';
import type { VariantProps } from 'tailwind-variants';
import { tv } from '../../../utils';

const badge = tv({
  base: 'inline-flex max-w-full shrink-0 items-center justify-center overflow-clip rounded-r3 whitespace-nowrap',
  variants: {
    // Figma Color는 gray만 남음(brand 삭제)
    variant: {
      weak: 'bg-chip-gray-bg text-chip-gray-fg',
      strong: 'bg-chip-gray-fg text-chip-gray-bg',
    },
    size: {
      lg: 'px-padding-p4 py-padding-p2 typography-body-3-semibold',
      md: 'px-1.75 py-0.75 typography-body-4-semi-bold',
      sm: 'px-1.75 py-0.75 typography-caption-1-medium',
    },
  },
  defaultVariants: { variant: 'weak', size: 'lg' },
});

type BadgeVariants = VariantProps<typeof badge>;

export type BadgeVariant = NonNullable<BadgeVariants['variant']>;
export type BadgeSize = NonNullable<BadgeVariants['size']>;

// span의 옛 color 속성으로 새지 않게 제외
export type BadgeProps = Omit<ComponentProps<'span'>, 'color'> & {
  variant?: BadgeVariant;
  size?: BadgeSize;
};

export const Badge = ({ variant, size, className, children, ...props }: BadgeProps) => (
  <span className={badge({ variant, size, className })} {...props}>
    {children}
  </span>
);
