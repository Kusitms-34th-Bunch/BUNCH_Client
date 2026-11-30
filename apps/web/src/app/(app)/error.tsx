'use client';

import { Button, GraphicExclamationInversedIcon, Header } from '@app/design-system';
import { captureException } from '@sentry/nextjs';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef } from 'react';
import { MAIN_TAB_PATHS } from '@/features/main-navigation/constants/tabs';
import { openTabPath } from '@/shared/bridge/client';
import { HeaderBackButton } from '@/shared/components/layout/HeaderBackButton';
import { PageShell } from '@/shared/components/layout/PageShell';
import { quietFocus } from '@/shared/lib/quietFocus';
import { claimChunkReload, goTo, isChunkLoadError, reloadPage } from './_error/chunkReload';
import styles from './_error/errorIconPop.module.css';

/**
 * 앱 화면을 그리다 난 오류(데이터 실패는 각 화면의 QueryBoundary가 맡음, #626, Figma 9140:51783)
 * 앱 틀은 그대로 두고 이 영역만 바꿈. 배포 뒤 화면 조각을 못 받은 오류면 한 번 새로고침
 */
export default function AppError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  /** 서버 화면을 다시 받은 뒤 이 영역을 다시 그림(Next 16 error 경계) */
  retry: () => void;
}) {
  const router = useRouter();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const descriptionId = useId();
  const chunkError = isChunkLoadError(error);

  useEffect(() => {
    // 배포 뒤 화면 조각 오류는 예상된 것이라 새로고침만 하고 보고하지 않음(다시 나면 보고)
    if (chunkError && claimChunkReload()) {
      reloadPage();
      return;
    }
    captureException(error);
    // 주소가 그대로라 화면 이동 초점(RouteFocus)이 움직이지 않아 직접 안내로 옮김
    if (headingRef.current) quietFocus(headingRef.current);
  }, [error, chunkError]);

  // iOS 쉘에서 다른 탭이면 번치 탭으로 전환(탭마다 WebView), 아니면 문서를 새로 받으며 이동
  const goHome = () => openTabPath(MAIN_TAB_PATHS.bunch, goTo);
  // 돌아갈 기록이 없으면(첫 화면·쉘 탭 첫 화면) 홈으로
  const goBack = () => (window.history.length > 1 ? router.back() : goHome());

  const tryAgain = () => (chunkError ? reloadPage() : retry());

  return (
    <PageShell
      header={<Header leading={<HeaderBackButton tone="subtle" onClick={goBack} />} />}
      bottom={
        <div className="gap-s4 pt-padding-p7 px-padding-p8 flex flex-col">
          <Button variant="secondary" className="w-full" onClick={goHome}>
            홈으로
          </Button>
          <Button className="w-full" onClick={tryAgain}>
            다시 시도
          </Button>
        </div>
      }
    >
      <div className="gap-s8 px-padding-p8 flex min-h-full flex-col items-center justify-center text-center">
        {/* 한 번 팝(동작 줄이기면 바로 보임) */}
        <GraphicExclamationInversedIcon className={`${styles.iconPop} shrink-0`} />
        <div className="gap-s2 flex flex-col items-center">
          {/* 초점이 오면 설명까지 함께 읽힘 */}
          <h1
            ref={headingRef}
            tabIndex={-1}
            aria-describedby={descriptionId}
            className="typography-body-1-semi-bold text-text-secondary break-keep"
          >
            일시적으로 화면을 불러오지 못했어요
          </h1>
          <p
            id={descriptionId}
            className="typography-body-4-semi-bold text-text-tertiary break-keep"
          >
            아래 버튼을 눌러 다시 시도할 수 있어요
          </p>
        </div>
      </div>
    </PageShell>
  );
}
