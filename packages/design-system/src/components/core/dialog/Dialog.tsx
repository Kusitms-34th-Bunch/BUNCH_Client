'use client';

import { AlertDialog } from '@base-ui/react/alert-dialog';
import { useRef, type ComponentProps, type ReactNode } from 'react';
import { mergeRefs } from 'react-simplikit';
import { blockKeysWhileClosing, cn } from '../../../utils';
import { Button, type ButtonProps } from '../button';
import { TextButton } from '../textButton';

export type DialogRootProps = {
  open: boolean;
  onOpenChange: (_open: boolean) => void;
  onOpenChangeComplete?: ((_open: boolean) => void) | undefined;
  children: ReactNode;
};
export type DialogContentProps = ComponentProps<'div'> & {
  backdropClassName?: string | undefined;
  /** 다른 대화상자(Drawer 등) 안에 포개 열 때도 딤을 그림. Base UI는 포개진 대화상자의 딤을 기본으로 그리지 않음 */
  backdropWhenNested?: boolean | undefined;
};
export type DialogMediaProps = ComponentProps<'div'>;
export type DialogTitleProps = ComponentProps<'h2'>;
export type DialogDescriptionProps = ComponentProps<'p'>;
export type DialogFooterProps = ComponentProps<'div'>;
// 크기는 Figma Dialog의 M 고정
export type DialogActionProps = Omit<ButtonProps, 'variant' | 'size'> & {
  appearance?: 'solid' | 'text';
  /** tertiary는 solid 취소 전용(흰 바탕·테두리). 확인이 warning(빨강)일 때 쓰는 취소 짝 */
  variant?: 'primary' | 'secondary' | 'tertiary' | 'warning';
};

const Root = ({ open, onOpenChange, onOpenChangeComplete, children }: DialogRootProps) => (
  <AlertDialog.Root
    open={open}
    onOpenChange={onOpenChange}
    onOpenChangeComplete={onOpenChangeComplete}
  >
    {children}
  </AlertDialog.Root>
);

const Content = ({
  className,
  backdropClassName,
  backdropWhenNested,
  children,
  ref,
  ...props
}: DialogContentProps) => {
  const popupRef = useRef<HTMLDivElement>(null);
  return (
    <AlertDialog.Portal>
      {/* 모달 모션(BunchMood.spec): 딤 100ms 페이드 인, 닫힘은 패널과 같은 100ms 페이드 아웃 */}
      {/* z-40: 겹쳐 뜬 화면(사진 상세 등 z-40) 위에서 열어도 가리지 않게. 같은 층에서는 나중에 붙는 포털이 위 */}
      <AlertDialog.Backdrop
        forceRender={backdropWhenNested}
        className={cn(
          'bg-overlay-dim-subtle fixed inset-0 z-40 transition-opacity duration-100 ease-[cubic-bezier(0,0,0.15,1)] data-ending-style:opacity-0 data-ending-style:ease-[cubic-bezier(0.35,0,1,1)] data-starting-style:opacity-0 motion-reduce:transition-none',
          backdropClassName,
        )}
      />
      <AlertDialog.Popup
        {...props}
        onKeyDownCapture={(event) => {
          blockKeysWhileClosing(event);
          props.onKeyDownCapture?.(event);
        }}
        onKeyUpCapture={(event) => {
          blockKeysWhileClosing(event);
          props.onKeyUpCapture?.(event);
        }}
        aria-modal="true"
        ref={mergeRefs(popupRef, ref)}
        initialFocus={() =>
          popupRef.current?.querySelector<HTMLElement>('[data-dialog-cancel]:not(:disabled)') ??
          popupRef.current?.querySelector<HTMLElement>('[data-dialog-confirm]:not(:disabled)') ??
          popupRef.current
        }
        className={cn(
          'bg-surface-primary rounded-r9 fixed top-1/2 left-1/2 z-40 flex max-h-[min(640px,calc(100dvh-32px))] w-77.75 max-w-[calc(100vw-32px)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-y-auto outline-none',
          // 패널: 중앙에서 scale 1.3→1·opacity 0→1 200ms, 닫힘은 크기 유지·100ms 페이드 아웃
          // 닫히는 동안 버튼을 다시 눌러 동작이 두 번 실행되지 않게 막음
          'transition-[scale,opacity] duration-200 ease-[cubic-bezier(0.03,0.4,0.1,1)] data-ending-style:pointer-events-none data-ending-style:opacity-0 data-ending-style:duration-100 data-ending-style:ease-[cubic-bezier(0.35,0,1,1)] data-starting-style:scale-130 data-starting-style:opacity-0 motion-reduce:transition-none',
          className,
        )}
      >
        {children}
      </AlertDialog.Popup>
    </AlertDialog.Portal>
  );
};

// 제목 위 56px 원형 이미지 자리(Figma Profile 변형). 이미지는 호출자가 children으로 전달
const Media = ({ className, ...props }: DialogMediaProps) => (
  <div
    {...props}
    className={cn(
      'mx-padding-p11 mt-padding-p8 size-14 shrink-0 overflow-hidden rounded-full [&>img]:size-full [&>img]:object-cover',
      className,
    )}
  />
);
const Title = ({ className, ...props }: DialogTitleProps) => (
  <AlertDialog.Title
    {...props}
    className={cn(
      'px-padding-p11 pt-padding-p11 text-text-primary typography-heading-1-semibold wrap-break-word break-keep',
      className,
    )}
  />
);
const Description = ({ className, ...props }: DialogDescriptionProps) => (
  <AlertDialog.Description
    {...props}
    className={cn(
      'px-padding-p11 mt-s4 text-text-tertiary typography-body-1-regular wrap-break-word break-keep',
      className,
    )}
  />
);
const Footer = ({ className, ...props }: DialogFooterProps) => (
  <div
    {...props}
    className={cn('gap-s4 p-padding-p8 pt-padding-p10 flex shrink-0 justify-end', className)}
  />
);
// solid 버튼은 Footer 안에서 같은 폭으로 나눠 가짐. 버튼 크기는 Figma Dialog의 M(높이 40)
const solidWidth = (appearance: DialogActionProps['appearance'], className: string | undefined) =>
  cn(appearance === 'solid' && 'min-w-0 flex-1', className);

// TextButton은 secondary·warning만 있음(Figma Varient)
const textVariant = (variant: DialogActionProps['variant']) =>
  variant === 'warning' ? 'warning' : 'secondary';

const Cancel = ({ appearance = 'solid', variant, className, ...props }: DialogActionProps) => (
  <AlertDialog.Close
    data-dialog-cancel=""
    render={
      appearance === 'text' ? (
        <TextButton children={props.children} variant={textVariant(variant)} size="md" />
      ) : (
        <Button children={props.children} variant={variant ?? 'secondary'} size="md" />
      )
    }
    {...props}
    className={solidWidth(appearance, className)}
  />
);
const Confirm = ({ appearance = 'solid', variant, className, ...props }: DialogActionProps) =>
  appearance === 'text' ? (
    <TextButton
      data-dialog-confirm=""
      variant={textVariant(variant)}
      size="md"
      className={className}
      {...props}
    />
  ) : (
    <Button
      data-dialog-confirm=""
      variant={variant ?? 'primary'}
      size="md"
      className={solidWidth(appearance, className)}
      {...props}
    />
  );

// oxlint-disable-next-line react/only-export-components -- Compound API 부품 구성
export const Dialog = { Root, Content, Media, Title, Description, Footer, Cancel, Confirm };

export type ConfirmDialogProps = Omit<DialogRootProps, 'children'> & {
  title: string;
  description?: string;
  /** 제목 위 프로필 이미지(Figma Profile (Side by Side)) */
  image?: ReactNode;
  /** 설명 아래 내용(Figma Label: 번치 줄 목록). 목록 의미·간격은 호출자 담당 */
  children?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel?: () => void;
  appearance?: 'solid' | 'text';
  confirmDisabled?: boolean;
  /** 요청 중 취소 막기(닫기는 호출자가 onOpenChange에서 막음) */
  cancelDisabled?: boolean;
  /** 다른 대화상자(Drawer 등) 안에서 열 때도 뒤를 딤 처리(어드민 Drawer 위 확인창) */
  backdropWhenNested?: boolean | undefined;
  /** 딤 색 바꾸기(어드민은 Figma `Overlay/overlay-scrim`) */
  backdropClassName?: string | undefined;
};
export const ConfirmDialog = ({
  title,
  description,
  image,
  children,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  appearance = 'solid',
  confirmDisabled,
  cancelDisabled,
  backdropWhenNested,
  backdropClassName,
  open,
  onOpenChange,
  onOpenChangeComplete,
}: ConfirmDialogProps) => (
  <Root
    open={open}
    onOpenChangeComplete={onOpenChangeComplete}
    onOpenChange={(nextOpen) => {
      if (!nextOpen) onCancel?.();
      onOpenChange(nextOpen);
    }}
  >
    <Content backdropWhenNested={backdropWhenNested} backdropClassName={backdropClassName}>
      {/* 이미지가 있으면 Figma Profile (Side by Side): 이미지·제목·설명 사이 6, 내용 폭 273이라 좌우 19 */}
      {image ? <Media className="mx-4.75">{image}</Media> : null}
      <Title className={image ? 'pt-s3 px-4.75' : undefined}>{title}</Title>
      {/* 내용이 있으면 Figma Label 간격(제목·설명 사이 18, 설명·내용 사이 16) */}
      {description ? (
        <Description className={image ? 'mt-s3 px-4.75' : children ? 'mt-s9' : undefined}>
          {description}
        </Description>
      ) : null}
      {/* 내용이 길면 내용만 스크롤하고 버튼은 늘 보임. 위아래 4px은 초점 테두리가 잘리지 않을 여백(간격은 16 유지) */}
      {children ? (
        <div className="mt-s6 px-padding-p11 -mb-1 min-h-0 overflow-y-auto py-1">{children}</div>
      ) : null}
      <Footer>
        {cancelLabel ? (
          <Cancel appearance={appearance} disabled={cancelDisabled}>
            {cancelLabel}
          </Cancel>
        ) : null}
        <Confirm appearance={appearance} disabled={confirmDisabled} onClick={onConfirm}>
          {confirmLabel}
        </Confirm>
      </Footer>
    </Content>
  </Root>
);

export type ActionDialogAction = {
  label: string;
  onClick: () => void;
  /** 기본값은 순서대로 primary·secondary·tertiary(Figma Profile (Stack)) */
  variant?: 'primary' | 'secondary' | 'tertiary' | 'warning';
  disabled?: boolean;
};
export type ActionDialogProps = Omit<DialogRootProps, 'children'> & {
  title: string;
  description?: string;
  /** 제목 위 프로필 이미지 */
  image?: ReactNode;
  /** 세로로 쌓는 동작 버튼. 누르면 onClick만 호출(닫기는 호출자 담당) */
  actions: ActionDialogAction[];
  /** 맨 아래 텍스트 버튼. 기본값 `취소` */
  cancelLabel?: string;
  /** 맨 아래 취소 모양. 기본 `text`, `solid`는 회색 채운 버튼(Figma Stack에서 취소가 SolidButton인 화면) */
  cancelAppearance?: 'text' | 'solid';
  onCancel?: () => void;
};
const defaultActionVariants = ['primary', 'secondary', 'tertiary'] as const;

/**
 * 여러 동작 중 하나를 고르는 확인창(Figma Dialog `Profile (Stack)`)
 * 버튼 세로 배치 + 맨 아래 「취소」, 첫 초점은 「취소」(ConfirmDialog와 같은 안전 정책)
 */
export const ActionDialog = ({
  title,
  description,
  image,
  actions,
  cancelLabel = '취소',
  cancelAppearance = 'text',
  onCancel,
  open,
  onOpenChange,
  onOpenChangeComplete,
}: ActionDialogProps) => (
  <Root
    open={open}
    onOpenChangeComplete={onOpenChangeComplete}
    onOpenChange={(nextOpen) => {
      if (!nextOpen) onCancel?.();
      onOpenChange(nextOpen);
    }}
  >
    {/* Figma Stack: 위 22px·아래 16px·좌우 22px(내용 폭 267px), 내용·버튼 사이 24px */}
    <Content className="px-padding-p11 pt-padding-p11 pb-padding-p8">
      {image ? <Media className="m-0">{image}</Media> : null}
      <Title className="pt-s3 px-0">{title}</Title>
      {description ? <Description className="mt-s3 px-0">{description}</Description> : null}
      <Footer className="mt-s12 flex-col p-0">
        {actions.map((action, index) => (
          <Button
            key={`${index}-${action.label}`}
            data-dialog-confirm=""
            variant={action.variant ?? defaultActionVariants[index] ?? 'tertiary'}
            size="md"
            className="w-full"
            disabled={action.disabled}
            onClick={action.onClick}
          >
            {action.label}
          </Button>
        ))}
        {cancelAppearance === 'solid' ? (
          // 세로 쌓기라 가로 나눔용 flex-1을 끔(높이 40 유지), 글자색은 Figma text-tertiary
          <Cancel className="text-text-tertiary w-full flex-none">{cancelLabel}</Cancel>
        ) : (
          <Cancel appearance="text" className="text-text-tertiary w-full">
            {cancelLabel}
          </Cancel>
        )}
      </Footer>
    </Content>
  </Root>
);
