import { render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { describe, expect, it } from 'vitest';
import { getPageLoadingCount } from '@/shared/lib/navigation/pageLoadingState';
import { BundleDetailStatus } from './BundleDetailStatus';

describe('BundleDetailStatus 받는 중', () => {
  it('가진 데이터 없이 들어오면 덮개 없이 본문 전체 스켈레톤과 받는 중 안내를 보인다', () => {
    const { container } = render(
      <BundleDetailStatus kind="loading" titleRef={createRef()} onRetry={() => {}} />,
    );
    expect(screen.getByRole('status').textContent).toBe('번들을 불러오는 중이에요');
    expect(container.querySelector('[aria-hidden="true"]')).not.toBeNull();
    expect(screen.queryByRole('heading')).toBeNull();
    expect(getPageLoadingCount()).toBe(0);
  });
});
