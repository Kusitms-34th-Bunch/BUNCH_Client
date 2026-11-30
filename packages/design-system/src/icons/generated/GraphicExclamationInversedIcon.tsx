// @generated — run `yarn icons:build` to update
import type { ComponentProps } from 'react';
import type { IconProps } from '../types';

const Shape = (props: ComponentProps<'svg'>) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width={72}
    height={72}
    fill="none"
    viewBox="0 0 72 72"
    {...props}
  >
    <rect width={72} height={72} fill="#fff" rx={20} />
    <path
      fill="#E1E2E5"
      d="M26 10h4v4h-4zM30 10h4v4h-4zM34 10h4v4h-4zM38 10h4v4h-4zM42 10h4v4h-4zM18 14h4v4h-4zM22 14h4v4h-4zM46 14h4v4h-4zM50 14h4v4h-4zM14 18h4v4h-4zM54 18h4v4h-4zM14 22h4v4h-4zM54 22h4v4h-4zM34 22h4v4h-4zM10 26h4v4h-4zM58 26h4v4h-4zM34 26h4v4h-4zM10 30h4v4h-4zM58 30h4v4h-4zM34 30h4v4h-4zM10 34h4v4h-4zM58 34h4v4h-4zM34 34h4v4h-4zM10 38h4v4h-4zM58 38h4v4h-4zM34 38h4v4h-4zM10 42h4v4h-4zM58 42h4v4h-4zM14 46h4v4h-4zM54 46h4v4h-4zM34 46h4v4h-4zM14 50h4v4h-4zM54 50h4v4h-4zM18 54h4v4h-4zM22 54h4v4h-4zM46 54h4v4h-4zM50 54h4v4h-4zM26 58h4v4h-4zM30 58h4v4h-4zM34 58h4v4h-4zM38 58h4v4h-4zM42 58h4v4h-4z"
    />
  </svg>
);

const GraphicExclamationInversedIcon = ({
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledby,
  ...props
}: Omit<IconProps, 'size'>) => {
  const hasAccessibleName = Boolean(ariaLabel?.trim() || ariaLabelledby?.trim());
  return (
    <Shape
      aria-hidden={hasAccessibleName ? undefined : true}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledby}
      focusable={false}
      role={hasAccessibleName ? 'img' : undefined}
      {...props}
    />
  );
};
export default GraphicExclamationInversedIcon;
