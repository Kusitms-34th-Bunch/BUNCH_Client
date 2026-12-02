import { act, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useFocusFirstInputOnEnter } from './useFocusFirstInputOnEnter';

function Form({ disabled = false }: { disabled?: boolean }) {
  const ref = useRef<HTMLFormElement>(null);
  useFocusFirstInputOnEnter(ref);
  return (
    <form ref={ref}>
      <input type="file" aria-label="사진" />
      <input aria-label="이름" defaultValue="여행쥬아" disabled={disabled} />
      <input aria-label="소개" />
    </form>
  );
}

const pointer = (coarse: boolean) =>
  vi
    .spyOn(window, 'matchMedia')
    .mockImplementation(
      (query: string) => ({ matches: coarse && query === '(pointer: coarse)' }) as MediaQueryList,
    );
const nextFrame = () =>
  act(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));

describe('useFocusFirstInputOnEnter', () => {
  afterEach(() => vi.restoreAllMocks());

  it('터치 기기면 들어온 뒤 파일 입력을 건너뛴 첫 입력란 끝에 커서를 둔다', async () => {
    pointer(true);
    render(<Form />);
    await nextFrame();

    const input = screen.getByRole<HTMLInputElement>('textbox', { name: '이름' });
    expect(document.activeElement).toBe(input);
    expect(input.selectionStart).toBe('여행쥬아'.length);
  });

  it('마우스·키보드 기기거나 첫 입력란이 잠겨 있으면 초점을 주지 않는다', async () => {
    pointer(false);
    const { unmount } = render(<Form />);
    await nextFrame();
    expect(document.activeElement).toBe(document.body);
    unmount();

    pointer(true);
    render(<Form disabled />);
    await nextFrame();
    expect(document.activeElement).toBe(document.body);
  });
});
