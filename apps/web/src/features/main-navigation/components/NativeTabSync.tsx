'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { takePendingTabPath } from '@/shared/bridge/client';
import { useNativeTabSync } from '@/shared/query/nativeTabSync';

/**
 * iOS 쉘 탭 WebView 사이의 맞춤. 앱 레이아웃에 한 번 둠
 * - 내 정보(지금 번치·프로필) 변화(`useNativeTabSync`)
 * - 다른 탭이 이 탭으로 넘긴 첫 화면 주소(`/bunch?tab=drafts`): 이 탭이 보이게 되면 그 주소로 이동
 */
export function NativeTabSync() {
  useNativeTabSync();
  const router = useRouter();

  useEffect(() => {
    const take = () => {
      if (document.visibilityState !== 'visible') return;
      const href = takePendingTabPath();
      if (href) router.push(href);
    };
    take();
    document.addEventListener('visibilitychange', take);
    return () => document.removeEventListener('visibilitychange', take);
  }, [router]);

  return null;
}
