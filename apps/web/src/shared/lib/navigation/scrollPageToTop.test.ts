import { afterEach, expect, it, vi } from 'vitest';
import { scrollPageToTop } from './scrollPageToTop';

const addMain = () => {
  const main = document.createElement('main');
  const scrollTo = vi.fn();
  main.scrollTo = scrollTo;
  document.body.append(main);
  return { main, scrollTo };
};
const reduceMotion = (reduce: boolean) =>
  vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: reduce } as MediaQueryList);

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

it('지금 화면을 브라우저 기본 smooth로 맨 위까지 올린다', () => {
  reduceMotion(false);
  const { scrollTo } = addMain();

  scrollPageToTop();

  expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
});

it('동작 줄이기면 바로 맨 위로 간다', () => {
  reduceMotion(true);
  const { scrollTo } = addMain();

  scrollPageToTop();

  expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'instant' });
});

it('전환 중 나가는 화면(inert)은 건너뛰고 들어오는 화면을 올린다', () => {
  reduceMotion(false);
  const entering = addMain();
  const leaving = addMain();
  leaving.main.setAttribute('inert', '');

  scrollPageToTop();

  expect(leaving.scrollTo).not.toHaveBeenCalled();
  expect(entering.scrollTo).toHaveBeenCalled();
});
