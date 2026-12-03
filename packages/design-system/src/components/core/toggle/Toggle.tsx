import type { ComponentProps } from 'react';
import { cn } from '../../../utils';

export type ToggleProps = Omit<ComponentProps<'input'>, 'type' | 'role' | 'children'>;

/**
 * 52×28 켬·끔 토글(Figma `Toggle`): native 체크박스에 `role="switch"`를 주고 트랙과 노브는 따로 그림
 * 꺼짐은 연한 트랙·노브 왼쪽, 켜짐은 진한 트랙·노브 오른쪽. 접근성 이름과 비활성 모양은 호출하는 쪽 담당(`ToggleListItem`이 행째 흐림)
 */
export const Toggle = ({ className, style, ...props }: ToggleProps) => (
  <span
    style={style}
    className={cn(
      'has-focus-visible:outline-border-brand h-s13 w-s19 relative inline-flex shrink-0 touch-manipulation rounded-full has-focus-visible:outline-2 has-focus-visible:outline-offset-2',
      className,
    )}
  >
    <input
      type="checkbox"
      // checkbox+switch는 네이티브 checked가 상태 노출, ARIA in HTML은 aria-checked 중복 사용 비권장
      // oxlint-disable-next-line jsx-a11y/role-has-required-aria-props
      role="switch"
      className="peer absolute inset-0 m-0 size-full cursor-pointer appearance-none opacity-0 disabled:cursor-not-allowed"
      {...props}
    />
    <span
      aria-hidden="true"
      className={cn(
        'bg-surface-tertiary peer-checked:bg-surface-inversed-lighter pointer-events-none size-full rounded-full',
        // 트랙 색도 노브와 같은 시간·곡선으로 바뀜
        'transition-colors duration-150 ease-out motion-reduce:transition-none',
        'forced-colors:border forced-colors:border-[CanvasText]',
      )}
    />
    <span
      aria-hidden="true"
      className={cn(
        'bg-surface-primary top-s2 left-s2 size-s10 pointer-events-none absolute rounded-full',
        'peer-checked:translate-x-s12 transition-transform duration-150 ease-out motion-reduce:transition-none',
        'forced-colors:bg-[CanvasText] forced-colors:forced-color-adjust-none',
      )}
    />
  </span>
);
