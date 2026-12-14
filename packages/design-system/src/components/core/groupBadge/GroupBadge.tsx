import type { ComponentProps } from 'react';
import type { VariantProps } from 'tailwind-variants';
import { tv } from '../../../utils';

const groupBadge = tv({
  base: 'inline-flex max-w-full shrink-0 items-center justify-center overflow-clip whitespace-nowrap',
  variants: {
    variant: { weak: '', fill: '' },
    color: { brand: '', gray: '', pink: '', green: '', orange: '' },
    size: {
      lg: 'px-padding-p4 py-padding-p2 rounded-r4 typography-body-3-regular',
      md: 'px-padding-p4 py-padding-p2 rounded-r3 typography-caption-1-regular',
      sm: 'px-padding-p3 py-padding-p1 rounded-r3 typography-caption-1-regular',
    },
  },
  compoundVariants: [
    { variant: 'weak', color: 'brand', class: 'bg-surface-brand-subtle-1 text-text-brand' },
    { variant: 'weak', color: 'gray', class: 'bg-surface-secondary text-text-tertiary' },
    { variant: 'weak', color: 'pink', class: 'bg-chip-pink-bg text-chip-pink-fg' },
    { variant: 'weak', color: 'green', class: 'bg-chip-green-bg text-chip-green-fg' },
    { variant: 'weak', color: 'orange', class: 'bg-chip-orange-bg text-chip-orange-fg' },
    { variant: 'fill', color: 'brand', class: 'bg-surface-brand text-text-inversed' },
    { variant: 'fill', color: 'gray', class: 'bg-surface-inversed-lighter text-text-inversed' },
    { variant: 'fill', color: 'pink', class: 'bg-chip-pink-fg text-chip-pink-bg' },
    { variant: 'fill', color: 'green', class: 'bg-chip-green-fg text-chip-green-bg' },
    { variant: 'fill', color: 'orange', class: 'bg-chip-orange-fg text-chip-orange-bg' },
  ],
  defaultVariants: { variant: 'weak', color: 'gray', size: 'lg' },
});

type GroupBadgeVariants = VariantProps<typeof groupBadge>;

export type GroupBadgeVariant = NonNullable<GroupBadgeVariants['variant']>;
export type GroupBadgeColor = NonNullable<GroupBadgeVariants['color']>;
export type GroupBadgeSize = NonNullable<GroupBadgeVariants['size']>;

export type GroupBadgeProps = ComponentProps<'span'> & {
  variant?: GroupBadgeVariant;
  color?: GroupBadgeColor;
  size?: GroupBadgeSize;
};

export const GroupBadge = ({
  variant,
  color,
  size,
  className,
  children,
  ...props
}: GroupBadgeProps) => (
  <span className={groupBadge({ variant, color, size, className })} {...props}>
    {children}
  </span>
);
