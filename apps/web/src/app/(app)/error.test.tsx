import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as ChunkReload from './_error/chunkReload';
import OverlayError from './@overlay/error';
import AppError from './error';

const captureException = vi.hoisted(() => vi.fn());
const router = vi.hoisted(() => ({ back: vi.fn() }));
const page = vi.hoisted(() => ({ reloadPage: vi.fn(), goTo: vi.fn() }));
vi.mock('@sentry/nextjs', () => ({ captureException }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('./_error/chunkReload', async (importOriginal) => ({
  ...(await importOriginal<typeof ChunkReload>()),
  reloadPage: page.reloadPage,
  goTo: page.goTo,
}));

const chunkError = () =>
  Object.assign(new Error('Loading chunk 123 failed.'), { name: 'ChunkLoadError' });

beforeEach(() => sessionStorage.clear());
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('앱 화면 오류', () => {
  it('안내와 두 버튼을 보이고, 오류를 보고하며 초점을 안내로 옮긴다', () => {
    const error = new Error('render bug');
    const { container } = render(<AppError error={error} retry={vi.fn()} />);
    // 느낌표 그래픽은 장식이라 보조기술에서 숨김
    expect(container.querySelector('svg[viewBox="0 0 72 72"][aria-hidden="true"]')).not.toBeNull();

    const heading = screen.getByRole('heading', {
      level: 1,
      name: '일시적으로 화면을 불러오지 못했어요',
    });
    expect(heading.getAttribute('aria-describedby')).toBe(
      screen.getByText('아래 버튼을 눌러 다시 시도할 수 있어요').id,
    );
    expect(screen.getByRole('button', { name: '홈으로' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '다시 시도' })).toBeTruthy();
    expect(captureException).toHaveBeenCalledWith(error);
    expect(document.activeElement).toBe(heading);
    expect(page.reloadPage).not.toHaveBeenCalled();
  });

  it('다시 시도는 Next의 retry로 이 영역을 다시 받아 그린다', async () => {
    const retry = vi.fn();
    render(<AppError error={new Error('render bug')} retry={retry} />);

    await userEvent.click(screen.getByRole('button', { name: '다시 시도' }));
    expect(retry).toHaveBeenCalled();
    expect(page.reloadPage).not.toHaveBeenCalled();
  });

  it('홈으로는 문서를 새로 받으며 번치 탭으로 간다(쉘이 아니면)', async () => {
    render(<AppError error={new Error('render bug')} retry={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: '홈으로' }));
    await waitFor(() => expect(page.goTo).toHaveBeenCalledWith('/bunch'));
  });

  it('뒤로 가기는 기록이 있으면 돌아가고, 없으면 홈으로 간다', async () => {
    const length = vi.spyOn(window.history, 'length', 'get').mockReturnValue(1);
    render(<AppError error={new Error('render bug')} retry={vi.fn()} />);
    const back = screen.getByRole('button', { name: '뒤로 가기' });

    await userEvent.click(back);
    await waitFor(() => expect(page.goTo).toHaveBeenCalledWith('/bunch'));
    expect(router.back).not.toHaveBeenCalled();

    length.mockReturnValue(3);
    await userEvent.click(back);
    expect(router.back).toHaveBeenCalledTimes(1);
    length.mockRestore();
  });

  it('화면 조각을 못 받은 오류면 보고 없이 한 번만 바로 새로고침한다', () => {
    render(<AppError error={chunkError()} retry={vi.fn()} />);
    expect(page.reloadPage).toHaveBeenCalledTimes(1);
    expect(captureException).not.toHaveBeenCalled();
    cleanup();

    // 새로고침 뒤 곧바로 같은 오류: 반복하지 않고 화면을 보임
    render(<AppError error={chunkError()} retry={vi.fn()} />);
    expect(page.reloadPage).toHaveBeenCalledTimes(1);
    expect(captureException).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole('heading', { name: '일시적으로 화면을 불러오지 못했어요' }),
    ).toBeTruthy();
  });

  it('화면 조각 오류에서 다시 시도는 새로고침한다', async () => {
    sessionStorage.setItem('bunch:chunk-reload-at', String(Date.now()));
    const retry = vi.fn();
    render(<AppError error={chunkError()} retry={retry} />);

    await act(() => userEvent.click(screen.getByRole('button', { name: '다시 시도' })));
    expect(page.reloadPage).toHaveBeenCalledTimes(1);
    expect(retry).not.toHaveBeenCalled();
  });

  it('겹쳐 띄운 화면의 오류도 같은 안내를 화면 전체 덮개로 보인다', () => {
    render(<OverlayError error={new Error('overlay bug')} retry={vi.fn()} />);
    const heading = screen.getByRole('heading', { name: '일시적으로 화면을 불러오지 못했어요' });
    expect(heading.closest('[data-screen-overlay]')).not.toBeNull();
  });

  it('겹친 화면 오류가 떠 있는 동안 뒤 화면을 inert로 두고, 닫히면 되돌린다', () => {
    const under = document.createElement('div');
    under.dataset.overlayUnder = '';
    document.body.append(under);
    const view = render(<OverlayError error={new Error('overlay bug')} retry={vi.fn()} />);
    expect(under.inert).toBe(true);
    view.unmount();
    expect(under.inert).toBe(false);
    under.remove();
  });
});
