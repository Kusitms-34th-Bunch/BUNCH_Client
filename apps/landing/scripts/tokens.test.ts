import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import source from '../tokens/tokens.json';
import { buildTokenCss } from './tokens';

const css = buildTokenCss(source);

describe('랜딩 토큰 CSS', () => {
  it('tokens.json을 바꾸면 tokens.css도 다시 만든다', () => {
    const saved = readFileSync(resolve(import.meta.dirname, '../tokens/tokens.css'), 'utf8');

    expect(saved).toBe(css);
  });

  it('의미 색은 기본 색을 참조하고 투명도를 유지한다', () => {
    expect(css).toContain('--color-surface-inversed-strong: var(--color-primitive-gray-900);');
    expect(css).toContain('--color-primitive-white-alpha-5: #ffffff0d;');
  });

  it('길이와 글자는 화면 배율을 따르고 완전히 둥근 모서리는 고정한다', () => {
    expect(css).toContain('--radius-r11: calc(30 * var(--spacing));');
    expect(css).toContain('--spacing-padding-p8: calc(16 * var(--spacing));');
    expect(css).toContain('--radius-full: 999px;');
    expect(css).toContain(
      '@utility typography-title-1-regular {\n  font-size: calc(30 * var(--text-px));\n  font-weight: 400;',
    );
  });

  it('JSON에 없는 기본 색을 참조하면 실패한다', () => {
    expect(() => buildTokenCss({ ...source, Primitive: {} })).toThrow('Missing primitive');
  });
});
