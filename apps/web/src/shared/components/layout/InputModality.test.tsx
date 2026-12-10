import { fireEvent, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { InputModality } from './InputModality';

const mode = () => document.documentElement.getAttribute('data-input');
const mockPointer = (coarse: boolean) =>
  vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: coarse } as MediaQueryList);

afterEach(() => vi.restoreAllMocks());

it('터치·마우스 뒤에는 표시를 달고, Tab·방향키를 누르면 뗀다', () => {
  mockPointer(false);
  render(<InputModality />);
  expect(mode()).toBeNull();

  fireEvent.pointerDown(document.body);
  expect(mode()).toBe('pointer');

  fireEvent.keyDown(document.body, { key: 'a' });
  expect(mode()).toBe('pointer');

  fireEvent.keyDown(document.body, { key: 'Tab' });
  expect(mode()).toBeNull();

  fireEvent.pointerDown(document.body);
  fireEvent.keyDown(document.body, { key: 'ArrowDown' });
  expect(mode()).toBeNull();

  fireEvent.pointerDown(document.body);
  fireEvent.keyDown(document.body, { key: 'Escape' });
  expect(mode()).toBeNull();
});

it('터치 기기는 첫 터치 전부터 표시를 달고, 화면에서 빠지면 뗀다', () => {
  mockPointer(true);
  const { unmount } = render(<InputModality />);
  expect(mode()).toBe('pointer');

  unmount();
  expect(mode()).toBeNull();
});
