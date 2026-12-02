import type { ReactNode } from 'react';
import { AdminSideBar, type AdminSideBarProps } from './AdminSideBar';
import { InAdminLayoutContext } from './inAdminLayoutContext';

export type AdminLayoutProps = AdminSideBarProps & {
  children: ReactNode;
};

/**
 * 관리 화면 공용 틀(Figma `어드민` 화면 1440px): 왼쪽 사이드바 280px + 본문(위 36px·좌우 32px, 남는 폭을 꽉 채움. 1440에서 1096px)
 * 본문 안 PageHeader·목록은 각 화면이 그림. `<main>`은 이 틀만 만듦
 */
export function AdminLayout({ children, ...sideBarProps }: AdminLayoutProps) {
  return (
    <div className="bg-surface-primary flex min-h-dvh">
      <AdminSideBar {...sideBarProps} />
      <main className="px-s14 pb-s14 min-w-0 flex-1 pt-9">
        <InAdminLayoutContext value={true}>{children}</InAdminLayoutContext>
      </main>
    </div>
  );
}
