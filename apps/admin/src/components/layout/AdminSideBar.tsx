import type { ReactNode } from 'react';
import {
  Button,
  LineAlertMediumIcon,
  LineMapPinMediumIcon,
  LineUserMediumIcon,
  ProfileImage,
} from '@app/design-system';
import { SideMenu } from '@app/design-system/admin';
import { Link, useRouterState } from '@tanstack/react-router';
import wordmark from '@/assets/images/logo/wordmark-dark.svg';
import defaultProfile from '@/assets/images/profile/default-profile.svg';

const text = {
  navigation: '관리 메뉴',
  logo: 'BUNCH',
  admin: 'ADMIN',
  logout: '로그아웃',
} as const;

type MenuPath = '/members' | '/reports' | '/spots';

const MENUS: { to: MenuPath; label: string; icon: ReactNode }[] = [
  { to: '/members', label: '회원 조회 및 정지', icon: <LineUserMediumIcon /> },
  { to: '/reports', label: '신고 조회 및 처리', icon: <LineAlertMediumIcon /> },
  { to: '/spots', label: '번치 스팟 관리', icon: <LineMapPinMediumIcon /> },
];

export type AdminSideBarProps = {
  /** 「접수」 상태 신고 건수. 0이면 배지 숨김(기능명세 9.2.1) */
  pendingReportCount: number;
  /** 로그인한 관리자 계정명 */
  accountName: string;
  /** 관리자 프로필 이미지. 없으면 기본 이미지 */
  profileImageSrc?: string | undefined;
  onLogout: () => void;
};

const isCurrent = (pathname: string, to: MenuPath) =>
  pathname === to || pathname.startsWith(`${to}/`);

/** 모든 관리 화면 왼쪽 사이드바(Figma `Side Bar` 8273:145256): 로고 · 메뉴 3개 · 관리자 프로필과 로그아웃 */
export function AdminSideBar({
  pendingReportCount,
  accountName,
  profileImageSrc,
  onLogout,
}: AdminSideBarProps) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  return (
    <aside className="bg-surface-secondary sticky top-0 flex h-dvh w-70 shrink-0 flex-col justify-between">
      <div className="gap-s12 flex flex-col">
        <div className="flex flex-col items-center">
          <div className="gap-s4 px-padding-p10 py-padding-p11 flex w-full items-center">
            {/* Figma 로고 틀 98×28 안에 워드마크 89×22 */}
            <span className="flex h-7 w-24.5 items-center justify-center">
              <img src={wordmark} alt={text.logo} width={89} height={22} />
            </span>
            <span className="bg-surface-inversed text-text-inversed typography-caption-1-medium rounded-r2 px-padding-p2 py-padding-p1">
              {text.admin}
            </span>
          </div>
          <hr className="border-border-primary w-62 border-t" />
        </div>
        <nav aria-label={text.navigation} className="px-s8">
          <ul className="gap-s4 flex flex-col">
            {MENUS.map((menu) => (
              <li key={menu.to}>
                <SideMenu
                  icon={menu.icon}
                  selected={isCurrent(pathname, menu.to)}
                  count={
                    menu.to === '/reports' && pendingReportCount > 0
                      ? pendingReportCount
                      : undefined
                  }
                  renderLink={({ className, 'aria-current': ariaCurrent, children }) => (
                    <Link to={menu.to} className={className} aria-current={ariaCurrent}>
                      {children}
                    </Link>
                  )}
                >
                  {menu.label}
                </SideMenu>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <div className="flex flex-col items-center">
        <hr className="border-border-primary w-62 border-t" />
        <div className="px-s10 py-s11 gap-s4 flex w-full items-center justify-between">
          <div className="gap-s4 flex min-w-0 items-center">
            {/* 바로 옆 계정명이 같은 정보라 장식(alt 비움). 테두리는 Figma `Profile Image` 인스턴스 값 */}
            <ProfileImage
              size="S"
              src={profileImageSrc ?? defaultProfile}
              className="border-border-tertiary border"
            />
            <p className="typography-body-1-semi-bold text-text-secondary truncate">
              {accountName}
            </p>
          </div>
          {/* Figma 로그아웃 글자색은 text-tertiary(core tertiary 버튼 기본은 text-primary) */}
          <Button
            variant="tertiary"
            size="sm"
            className="text-text-tertiary shrink-0"
            onClick={onLogout}
          >
            {text.logout}
          </Button>
        </div>
      </div>
    </aside>
  );
}
