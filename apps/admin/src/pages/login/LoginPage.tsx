import { useNavigate } from '@tanstack/react-router';
import { LoginForm } from '@/features/auth/components/LoginForm';

/** 로그인 화면(기능명세 9.1): 사이드바 없이 화면 가운데 로그인 카드 */
export function LoginPage() {
  const navigate = useNavigate();
  return (
    <main className="bg-surface-primary flex min-h-dvh items-center justify-center">
      <LoginForm onSuccess={() => void navigate({ to: '/members' })} />
    </main>
  );
}
