import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Pagination } from './Pagination';

afterEach(cleanup);

const numbers = () =>
  within(screen.getByRole('navigation', { name: '페이지' }))
    .getAllByRole('button')
    .map((button) => button.textContent)
    .filter((textContent) => textContent !== '');

describe('Pagination', () => {
  it('지금 페이지가 든 4개 묶음만 보여 주고 지금 페이지를 표시한다', () => {
    render(<Pagination page={6} pageCount={10} onPageChange={() => {}} />);

    expect(numbers()).toEqual(['5', '6', '7', '8']);
    expect(screen.getByRole('button', { name: '6' })).toHaveAttribute('aria-current', 'page');
  });

  it('마지막 묶음은 남은 번호만 보여 주고 다음은 끄며 이전은 앞 묶음 첫 페이지로 옮긴다', () => {
    const onPageChange = vi.fn();
    render(<Pagination page={9} pageCount={10} onPageChange={onPageChange} />);

    expect(numbers()).toEqual(['9', '10']);
    expect(screen.getByRole('button', { name: '다음 페이지 묶음' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: '이전 페이지 묶음' }));
    expect(onPageChange).toHaveBeenCalledWith(5);
  });

  it('첫 묶음에서는 이전을 끄고 다음은 다음 묶음 첫 페이지로 옮긴다', () => {
    const onPageChange = vi.fn();
    render(<Pagination page={2} pageCount={10} onPageChange={onPageChange} />);

    expect(screen.getByRole('button', { name: '이전 페이지 묶음' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: '다음 페이지 묶음' }));
    expect(onPageChange).toHaveBeenCalledWith(5);
  });
});
