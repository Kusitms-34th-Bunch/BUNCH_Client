import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TabPendingSkeleton } from './TabPendingSkeleton';

let pathname = '/photos';
vi.mock('next/navigation', () => ({ usePathname: () => pathname }));
vi.mock('@/features/photo-box/components', () => ({ PhotoBoxSkeleton: () => <p>사진함 모양</p> }));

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
    const { container, getByText } = render(<TabPendingSkeleton />);

    expect(getByText('사진함 모양').closest('.group\\/main')).not.toBeNull();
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

  it('쉘 밖(브라우저)에서는 탭 바 표식을 두지 않는다', () => {
    const { container, getByText } = render(<TabPendingSkeleton />);

    expect(getByText('사진함 모양')).toBeInTheDocument();
    expect(container.querySelector('[data-native-tab-bar], [data-main-tab-bar]')).toBeNull();
  });

  it('탭 첫 화면이 아니면 아무것도 그리지 않는다', () => {
    pathname = '/photos/3';
    const { container } = render(<TabPendingSkeleton />);

    expect(container).toBeEmptyDOMElement();
  });
});
