import type { CSSProperties } from 'react';
import { Wordmark } from '@/shared/components/Wordmark';
import { WORDMARK_COLUMNS, WORDMARK_MODULES, WORDMARK_ROWS } from '@/shared/constants/wordmark';

const toPercent = (count: number, total: number) => `${(count / total) * 100}%`;
// 조립이 끝나면 조각 사이에 실선이 비치지 않도록 한 장짜리 로고로 덮는 시각
const ASSEMBLED_AT = Math.max(...WORDMARK_MODULES.map(({ arrivedAt }) => arrivedAt));

// 페이지를 열자마자 재생되므로 스크립트를 기다리지 않는 CSS 애니메이션 사용
const getModuleStyle = (module: (typeof WORDMARK_MODULES)[number]) =>
  ({
    left: toPercent(module.column, WORDMARK_COLUMNS),
    top: toPercent(module.row, WORDMARK_ROWS),
    width: toPercent(1, WORDMARK_COLUMNS),
    height: toPercent(1, WORDMARK_ROWS),
    '--from-x': `${module.fromColumns * 100}%`,
    '--from-y': `${module.fromRows * 100}%`,
    '--module-delay': `${module.startAt}s`,
    '--fade-duration': `${(module.shownAt - module.startAt).toFixed(3)}s`,
    '--move-duration': `${(module.arrivedAt - module.startAt).toFixed(3)}s`,
  }) as CSSProperties;

export function IntroLogo() {
  return (
    <div data-intro="logo" className="absolute inset-0">
      <h1 className="desktop:h-143 desktop:w-572 absolute top-334 left-1/2 h-71.5 w-286 -translate-x-1/2">
        <span className="sr-only">bunch</span>
        {WORDMARK_MODULES.map((module) => (
          <span
            key={`${module.column}-${module.row}`}
            aria-hidden="true"
            className="animate-module bg-surface-primary absolute motion-reduce:animate-none"
            style={getModuleStyle(module)}
          />
        ))}
        <Wordmark
          aria-hidden="true"
          className="animate-assembled absolute inset-0 size-full motion-reduce:animate-none"
          style={{ animationDelay: `${ASSEMBLED_AT}s` }}
        />
      </h1>
      <p className="animate-rise typography-body-1-regular desktop:top-521 desktop:typography-title-1-regular absolute inset-x-0 top-427.5 text-center [--rise-delay:2.05s] [--rise-duration:1.1s] motion-reduce:animate-none">
        함께한 순간이 모이는 곳
      </p>
    </div>
  );
}
