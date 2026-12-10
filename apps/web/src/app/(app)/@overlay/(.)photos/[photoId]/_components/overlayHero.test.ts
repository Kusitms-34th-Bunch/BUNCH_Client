import { afterEach, expect, it } from 'vitest';
import { flyHero } from './overlayHero';

const boxed = <T extends HTMLElement>(element: T, left: number, top: number, size: number) => {
  element.getBoundingClientRect = () =>
    ({ left, top, width: size, height: size }) as unknown as DOMRect;
  return element;
};

// jsdom에는 Web Animations가 없어 테스트 동안만 붙임
afterEach(() => {
  Reflect.deleteProperty(Element.prototype, 'animate');
  document.body.replaceChildren();
});

it('날아가는 복사본은 애니메이션이 시작되기 전에도 출발 위치(칸 크기)에 놓인다', () => {
  // 애니메이션이 아직 첫 프레임을 적용하지 않은 상태
  Object.defineProperty(Element.prototype, 'animate', {
    configurable: true,
    value: () => ({ finished: new Promise(() => {}), cancel() {} }),
  });
  const source = boxed(document.createElement('div'), 0, 0, 100);
  const target = boxed(document.createElement('img'), 0, 200, 400);

  flyHero({ source, target }, 'open');
  const copy = document.querySelector('canvas');
  expect(copy?.style.transform).toBe('translate(-150px, -350px) scale(0.25)');

  flyHero({ source, target }, 'close');
  expect(document.querySelectorAll('canvas')[1]?.style.transform).toBe(
    'translate(0px, 0px) scale(1)',
  );
});
