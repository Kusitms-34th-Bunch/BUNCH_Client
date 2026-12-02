/* eslint-disable react-refresh/only-export-components -- Compound API 부품을 객체 하나로 묶어 export */

import { Dialog } from '@base-ui/react/dialog';
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useId,
  useRef,
  type ComponentProps,
  type ReactNode,
  type RefObject,
} from 'react';
import { blockKeysWhileClosing, cn } from '../../../utils';
import { AdminHeader, type AdminHeaderProps } from '../adminHeader';

export type DrawerRootProps = {
  open: boolean;
  onOpenChange: (_open: boolean) => void;
  onOpenChangeComplete?: ((_open: boolean) => void) | undefined;
  children: ReactNode;
};
export type DrawerContentProps = ComponentProps<'div'> & {
  /** 닫힌 뒤 초점을 보낼 요소. 없거나 null을 돌려주면 연 요소로 되돌림(Base UI 기본) */
  finalFocus?: (() => HTMLElement | null | undefined) | undefined;
};
export type DrawerHeaderProps = Omit<AdminHeaderProps, 'close' | 'titleAs' | 'titleProps'> & {
  /** 닫기 버튼(필수: Scrim을 눌러도 닫히지 않아 마우스 사용자의 닫기 수단). `onClick`을 빼면 패널을 닫음 */
  close: { label: string; onClick?: (() => void) | undefined };
};
export type DrawerBodyProps = ComponentProps<'div'>;
export type DrawerFooterProps = ComponentProps<'div'>;

type DrawerContextValue = {
  onOpenChange: (_open: boolean) => void;
};
type DrawerContentContextValue = {
  titleId: string;
  titleRef: RefObject<HTMLHeadingElement | null>;
  /** 제목이 그려질 때 부름. 이미 제목이 그려진 적이 있으면 true(패널 안 화면 바꾸기라 새 제목으로 초점을 옮김) */
  registerHeader: () => boolean;
};

const DrawerContext = createContext<DrawerContextValue | null>(null);
const DrawerContentContext = createContext<DrawerContentContextValue | null>(null);

const useDrawerContext = () => {
  const context = use(DrawerContext);
  if (!context) throw new Error('Drawer 부품은 Drawer.Root 안에서 사용합니다.');
  return context;
};
const useDrawerContentContext = () => {
  const context = use(DrawerContentContext);
  if (!context) throw new Error('Drawer.Header는 Drawer.Content 안에서 사용합니다.');
  return context;
};

// 열기 250ms·닫기 200ms, 바텀시트와 같은 감속 곡선(Drawer.spec 「모션」 제안)
const motion =
  'transition-[translate,opacity] duration-250 ease-[cubic-bezier(0,0,0.35,1)] data-ending-style:duration-200';

const Root = ({ open, onOpenChange, onOpenChangeComplete, children }: DrawerRootProps) => (
  <DrawerContext value={{ onOpenChange }}>
    {/* Scrim을 눌러도 닫지 않음(메모 입력 중 실수 방지, Drawer.spec 「확인할 항목」). Esc·닫기 버튼은 유지 */}
    <Dialog.Root
      open={open}
      onOpenChange={onOpenChange}
      onOpenChangeComplete={onOpenChangeComplete}
      disablePointerDismissal
    >
      {children}
    </Dialog.Root>
  </DrawerContext>
);

const Content = ({ className, children, finalFocus, ...props }: DrawerContentProps) => {
  const titleId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);

  return (
    <Dialog.Portal>
      <Dialog.Backdrop
        data-drawer-scrim=""
        className={cn(
          // Figma 변수 이름과 같은 토큰(값은 토큰 동기화로 맞춤)
          'bg-overlay-scrim fixed inset-0',
          motion,
          'data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none',
        )}
      />
      <Dialog.Popup
        {...props}
        aria-labelledby={titleId}
        aria-modal="true"
        // 첫 초점은 제목: 무엇이 열렸는지 먼저 읽히게(Drawer.spec 「확인할 항목」)
        initialFocus={titleRef}
        // 연 요소가 닫히는 사이 사라질 수 있으면(목록 갱신) 호출자가 다른 자리를 고름
        finalFocus={finalFocus ? () => finalFocus() ?? true : undefined}
        onKeyDownCapture={(event) => {
          blockKeysWhileClosing(event);
          props.onKeyDownCapture?.(event);
        }}
        onKeyUpCapture={(event) => {
          blockKeysWhileClosing(event);
          props.onKeyUpCapture?.(event);
        }}
        className={cn(
          'bg-surface-primary fixed top-0 right-0 flex h-dvh w-165 max-w-full flex-col outline-none',
          motion,
          // 오른쪽 밖에서 들어옴. 동작 줄이기면 이동 없이 투명도만
          'data-ending-style:translate-x-full data-starting-style:translate-x-full',
          'motion-reduce:data-ending-style:translate-x-0 motion-reduce:data-ending-style:opacity-0 motion-reduce:data-starting-style:translate-x-0 motion-reduce:data-starting-style:opacity-0',
          // 닫히는 동안 버튼을 다시 눌러 동작이 두 번 실행되지 않게 막음
          'data-ending-style:pointer-events-none',
          className,
        )}
      >
        <ContentScope titleId={titleId} titleRef={titleRef}>
          {children}
        </ContentScope>
      </Dialog.Popup>
    </Dialog.Portal>
  );
};

// Popup 안쪽이라 열 때마다 새로 그려져 「제목이 그려진 적 있음」 기록이 닫으면 지워짐(Content는 닫혀도 남음)
const ContentScope = ({
  titleId,
  titleRef,
  children,
}: Pick<DrawerContentContextValue, 'titleId' | 'titleRef'> & { children: ReactNode }) => {
  const headerMountedRef = useRef(false);
  // 값이 렌더마다 바뀌면 제목 효과가 다시 돌아 초점을 빼앗으므로 고정
  const registerHeader = useCallback(() => {
    const mounted = headerMountedRef.current;
    headerMountedRef.current = true;
    return mounted;
  }, []);
  return (
    <DrawerContentContext value={{ titleId, titleRef, registerHeader }}>
      {children}
    </DrawerContentContext>
  );
};

const Header = ({ close, ...props }: DrawerHeaderProps) => {
  const { onOpenChange } = useDrawerContext();
  const { titleId, titleRef, registerHeader } = useDrawerContentContext();

  // 패널 안 화면이 바뀌어 새 제목이 그려지면(호출자가 key를 바꿈) 그 제목으로 초점을 옮김. 처음 열 때는 Popup의 initialFocus가 맡음
  useEffect(() => {
    if (registerHeader()) titleRef.current?.focus();
  }, [registerHeader, titleRef]);

  return (
    <AdminHeader
      {...props}
      className={cn('shrink-0', props.className)}
      titleProps={{ id: titleId, ref: titleRef, tabIndex: -1 }}
      close={{ label: close.label, onClick: close.onClick ?? (() => onOpenChange(false)) }}
    />
  );
};

// 제목줄과 24px, 하단 영역과 32px 띄우고 이 영역만 스크롤
// 안에 누를 것이 없어도 키보드로 스크롤하게 초점을 받음(이름은 두지 않음, 패널 이름과 겹쳐 두 번 읽히지 않게)
// 넘칠 때만 주면 크기 감지가 필요해 늘 줌. 짧은 내용에서는 Tab이 한 번 더 머묾
const Body = ({ className, ...props }: DrawerBodyProps) => {
  return (
    <div
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- 누를 것 없는 스크롤 영역을 키보드로 스크롤하려면 초점 필요(axe scrollable-region-focusable)
      tabIndex={0}
      // 스크롤바는 얇게(2026-12-01 사용자 요청)
      className={cn(
        'pt-s12 pb-s14 px-padding-p16 focus-visible:outline-border-brand min-h-0 flex-1 overflow-y-auto scrollbar-thin outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2',
        className,
      )}
      {...props}
    />
  );
};

const Footer = ({ className, ...props }: DrawerFooterProps) => (
  <div
    className={cn(
      'border-border-tertiary px-padding-p16 py-padding-p8 gap-s8 flex shrink-0 border-t',
      className,
    )}
    {...props}
  />
);

/**
 * 어드민 상세 패널(Figma `어드민` 화면의 `Drawer`·`Scrim`): 화면 오른쪽 660px, 제목줄 · 스크롤 내용 · 하단 고정 버튼
 * 열림 상태와 패널 안 화면(상세 ↔ 신고 내역)은 호출자가 소유
 */
export const Drawer = { Root, Content, Header, Body, Footer };
