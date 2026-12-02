import type * as designSystem from '@app/design-system';
import type { ReactElement } from 'react';
import { toast } from '@app/design-system';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render as baseRender, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSession } from '@/api/auth/api';
import { createQueryClient } from '@/providers/queryClient';
import { LoginForm } from './LoginForm';

// 로그인 요청은 테스트용 판정(사용자 이름 demo·비밀번호 demo만 성공)으로 바꾸고, 예외는 테스트마다 만듦
// 토스트는 호출만 확인
vi.mock('@app/design-system', async (importOriginal) => ({
  ...(await importOriginal<typeof designSystem>()),
  toast: vi.fn(),
}));

vi.mock('@/api/auth/api', () => ({
  createSession: vi.fn(async ({ username, password }: { username: string; password: string }) => {
    await new Promise((resolve) => setTimeout(resolve, 50));
    return username === 'demo' && password === 'demo'
      ? { status: 'success', profile: { username: 'demo', profileImageUrl: null } }
      : { status: 'invalid' };
  }),
}));

afterEach(cleanup);

const render = (ui: ReactElement) =>
  baseRender(<QueryClientProvider client={createQueryClient()}>{ui}</QueryClientProvider>);

const fill = (username: string, password: string) => {
  fireEvent.change(screen.getByLabelText('사용자 이름'), { target: { value: username } });
  fireEvent.change(screen.getByLabelText('비밀번호'), { target: { value: password } });
};
const submitButton = () => screen.getByRole('button', { name: '로그인 하기' });

describe('LoginForm', () => {
  it('화면 읽기용 「로그인」 제목과 비밀번호를 가리는 입력란을 그린다', () => {
    render(<LoginForm onSuccess={() => {}} />);

    expect(screen.getByRole('heading', { level: 1, name: '로그인' })).toBeInTheDocument();
    expect(screen.getByLabelText('비밀번호')).toHaveAttribute('type', 'password');
    expect(screen.getByPlaceholderText('사용자 이름을 입력해주세요.')).toBeInTheDocument();
  });

  it('둘 다 입력해야 버튼이 켜지고 공백만이면 빈 값으로 본다', () => {
    render(<LoginForm onSuccess={() => {}} />);
    expect(submitButton()).toBeDisabled();

    fill('demo', '');
    expect(submitButton()).toBeDisabled();

    fill('   ', 'demo');
    expect(submitButton()).toBeDisabled();

    fill('demo', 'demo');
    expect(submitButton()).toBeEnabled();
  });

  it('맞지 않으면 두 입력란 아래에 오류를 보이고 값을 유지하며 버튼을 끈다', async () => {
    const onSuccess = vi.fn();
    render(<LoginForm onSuccess={onSuccess} />);
    fill('capymara', 'wrong');

    fireEvent.click(submitButton());

    expect(await screen.findByText('사용자 이름을 다시 한 번 확인해주세요.')).toBeInTheDocument();
    expect(screen.getByText('비밀번호를 다시 한 번 확인해주세요.')).toBeInTheDocument();
    expect(screen.getByLabelText('사용자 이름')).toHaveValue('capymara');
    expect(submitButton()).toBeDisabled();
    expect(onSuccess).not.toHaveBeenCalled();
    // 버튼이 꺼져도 초점은 첫 입력란으로
    expect(screen.getByLabelText('사용자 이름')).toHaveFocus();
  });

  it.each(['사용자 이름', '비밀번호'])(
    '%s 하나만 고쳐도 두 오류를 함께 지우고 버튼이 켜진다',
    async (field) => {
      render(<LoginForm onSuccess={() => {}} />);
      fill('capymara', 'wrong');
      fireEvent.click(submitButton());
      await screen.findByText('사용자 이름을 다시 한 번 확인해주세요.');

      fireEvent.change(screen.getByLabelText(field), { target: { value: 'demo' } });
      expect(screen.queryByText('사용자 이름을 다시 한 번 확인해주세요.')).toBeNull();
      expect(screen.queryByText('비밀번호를 다시 한 번 확인해주세요.')).toBeNull();
      expect(submitButton()).toBeEnabled();
    },
  );

  it('맞으면 성공을 알리고 요청 중에는 버튼을 끈다', async () => {
    const onSuccess = vi.fn();
    render(<LoginForm onSuccess={onSuccess} />);
    fill('demo', 'demo');

    fireEvent.click(submitButton());
    // 연타해도 요청은 한 번
    fireEvent.click(submitButton());
    await waitFor(() => expect(submitButton()).toBeDisabled());

    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
  });

  it('요청 중에 두 입력란을 고치면 이전 요청의 불일치 결과를 붙이지 않는다', async () => {
    render(<LoginForm onSuccess={() => {}} />);
    fill('capymara', 'wrong');

    fireEvent.click(submitButton());
    fill('demo', 'demo');

    await waitFor(() => expect(submitButton()).toBeEnabled());
    expect(screen.queryByText('사용자 이름을 다시 한 번 확인해주세요.')).toBeNull();
    expect(screen.queryByText('비밀번호를 다시 한 번 확인해주세요.')).toBeNull();
  });

  it('요청이 예외로 끝나면 입력값을 유지하고 다시 제출할 수 있다', async () => {
    vi.mocked(createSession).mockRejectedValueOnce(new Error('network'));
    const onSuccess = vi.fn();
    render(<LoginForm onSuccess={onSuccess} />);
    fill('demo', 'demo');

    fireEvent.click(submitButton());

    await waitFor(() => expect(submitButton()).toBeEnabled());
    expect(toast).toHaveBeenCalledWith('일시적인 오류가 발생했어요. 다시 시도해 주세요.');
    expect(screen.getByLabelText('사용자 이름')).toHaveValue('demo');
    expect(screen.getByLabelText('비밀번호')).toHaveValue('demo');
    expect(screen.getByLabelText('사용자 이름')).toHaveFocus();
    expect(screen.queryByText('사용자 이름을 다시 한 번 확인해주세요.')).toBeNull();

    fireEvent.click(submitButton());
    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
  });
});
