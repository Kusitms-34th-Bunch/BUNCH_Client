import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TabPendingSkeleton } from './TabPendingSkeleton';

let pathname = '/photos';
vi.mock('next/navigation', () => ({ usePathname: () => pathname }));
// 묶음 export가 사진 넘기기(swiper)까지 불러 테스트 환경에서 못 읽어서, 실제 스켈레톤 파일만 이어 줌
vi.mock('@/features/photo-box/components', async () => ({
  PhotoBoxSkeleton: (await import('@/features/photo-box/components/home/PhotoBoxSkeleton'))
    .PhotoBoxSkeleton,
}));

afterEach(() => {
  vi.restoreAllMocks();
  pathname = '/photos';
  Reflect.deleteProperty(window, 'ReactNativeWebView');
});

describe('TabPendingSkeleton', () => {
  it('iOS 쉘에서는 탭 화면과 같은 여백 변수 안에 그리고 시스템 탭 바 표식을 둔다(#664)', () => {
    Object.assign(window, { ReactNativeWebView: {} });
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)',
    );
    const { container } = render(<TabPendingSkeleton />);

    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('사진함을 불러오는 중이에요');
    expect(status.closest('.group\\/main')).not.toBeNull();
    expect(container.querySelector('[data-native-tab-bar]')).not.toBeNull();
    expect(container.querySelector('[data-main-tab-bar]')).toBeNull();
  });

  it('안드로이드 쉘은 웹 막대 표식을 둔다', () => {
    Object.assign(window, { ReactNativeWebView: {} });
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Linux; Android 15)');
    const { container } = render(<TabPendingSkeleton />);

    expect(container.querySelector('[data-main-tab-bar]')).not.toBeNull();
    expect(container.querySelector('[data-native-tab-bar]')).toBeNull();
  });

  it('iPadOS(데스크톱 UA·터치)도 iOS로 보고 시스템 탭 바 표식을 둔다', () => {
    Object.assign(window, { ReactNativeWebView: {} });
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
    );
    vi.spyOn(navigator, 'maxTouchPoints', 'get').mockReturnValue(5);
    const { container } = render(<TabPendingSkeleton />);

    expect(container.querySelector('[data-native-tab-bar]')).not.toBeNull();
  });

  it('쉘 밖(브라우저)도 실제 탭 화면처럼 웹 막대 표식을 둔다', () => {
    const { container } = render(<TabPendingSkeleton />);

    expect(screen.getByRole('status')).toHaveTextContent('사진함을 불러오는 중이에요');
    expect(container.querySelector('[data-main-tab-bar]')).not.toBeNull();
    expect(container.querySelector('[data-native-tab-bar]')).toBeNull();
  });

  it('탭 첫 화면이 아니면 아무것도 그리지 않는다', () => {
    pathname = '/photos/3';
    const { container } = render(<TabPendingSkeleton />);

    expect(container).toBeEmptyDOMElement();
  });
});
