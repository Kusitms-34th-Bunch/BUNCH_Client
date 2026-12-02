import { Skeleton } from '@app/design-system';
import { useContext, useEffect, useRef } from 'react';
import { InAdminLayoutContext } from '@/components/layout/inAdminLayoutContext';

const text = { loading: '화면을 불러오는 중' } as const;

/** 메뉴 화면 코드를 받는 동안 본문 자리(router `defaultPendingComponent`). 사이드바 틀 안에서만 제목·목록 모양을 흉내 냄 */
export function RoutePending() {
  const inLayout = useContext(InAdminLayoutContext);
  const statusRef = useRef<HTMLSpanElement>(null);
  // 내용을 가진 채 끼워진 status는 읽지 않는 화면 읽기 프로그램이 있어, 빈 채로 붙인 뒤 문구를 채움(skeleton.md)
  useEffect(() => {
    if (statusRef.current) statusRef.current.textContent = text.loading;
  }, [inLayout]);
  // 처음 접속처럼 틀이 아직 없으면 그리지 않음(틀 없이 화면 전체에 회색 상자가 뜨지 않게)
  if (!inLayout) return null;
  return (
    <div className="gap-s10 flex flex-col">
      <span ref={statusRef} role="status" className="sr-only" />
      <Skeleton className="h-9 w-60" />
      <Skeleton className="h-120 w-full" />
    </div>
  );
}
