import { useNavigate, useRouter } from '@tanstack/react-router';
import { useEffect } from 'react';
import { clearFeedbackSession } from '@/components/layout/feedbackWidgetLoader';
import { LoginForm } from '@/features/auth/components/LoginForm';

/** 로그인 화면(기능명세 9.1): 사이드바 없이 화면 가운데 로그인 카드 */
export function LoginPage() {
  const navigate = useNavigate();
  const router = useRouter();
  // 입력하는 동안 관리 화면 틀과 첫 화면 코드를 미리 받아, 로그인하면 바로 넘어감
  // route 전체 미리 불러오기(preloadRoute)는 내 정보 확인(beforeLoad)까지 돌아 401을 한 번 더 부르므로 코드만 받음
  useEffect(() => {
    void router.loadRouteChunk(router.routesById['/_admin']);
    void router.loadRouteChunk(router.routesById['/_admin/reports']);
  }, [router]);
  return (
    <main className="bg-surface-primary flex min-h-dvh items-center justify-center">
      <LoginForm
        onSuccess={() => {
          // 로그아웃 없이 쿠키만 끊긴 공용 PC에서 이전 팀원 참여를 이어받지 않게
          clearFeedbackSession();
          void navigate({ to: '/reports', replace: true });
        }}
      />
    </main>
  );
}
