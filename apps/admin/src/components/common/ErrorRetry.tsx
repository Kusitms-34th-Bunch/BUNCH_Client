import { Button, cn } from '@app/design-system';
import { TEMPORARY_ERROR } from '@/lib/messages';

export type ErrorRetryProps = {
  /** 「다시 시도」를 눌렀을 때(실패한 조회를 다시 받음) */
  onRetry: () => void;
  /** 다시 받는 중. 버튼은 그대로 두고(초점 유지) aria-busy, 그사이 다시 누르면 무시 */
  retrying?: boolean | undefined;
  /**
   * 화면 읽기에 알리는 방식
   * - text: 글자만(실패 토스트가 따로 알림)
   * - alert: 나타날 때 읽음(토스트가 없는 실패)
   * - hidden: 화면의 상태 영역이 이미 읽어 여기 글자는 읽히지 않게
   */
  speech?: 'text' | 'alert' | 'hidden' | undefined;
  /** 다시 받는 중 화면 읽기에 알릴 문구(화면의 상태 영역이 없는 자리) */
  busyText?: string | undefined;
  className?: string | undefined;
};

/**
 * 조회 실패 안내와 「다시 시도」(앱 화면 오류 Figma 9001:52464의 구성을 어드민 자리에 맞춤)
 * 렌더 오류가 아니라 제목은 「정보를 불러오지 못했어요」(2026-12-03 사용자 결정), 「홈으로」는 사이드바가 있어 뺌
 */
export function ErrorRetry({
  onRetry,
  retrying,
  speech = 'text',
  busyText,
  className,
}: ErrorRetryProps) {
  return (
    <div className={cn('gap-s8 flex flex-col items-center text-center', className)}>
      <div
        role={speech === 'alert' ? 'alert' : undefined}
        aria-hidden={speech === 'hidden' || undefined}
        className="gap-s2 flex flex-col items-center"
      >
        <p className="typography-heading-2-semibold text-text-primary break-keep">
          정보를 불러오지 못했어요
        </p>
        <p className="typography-body-4-semi-bold text-text-tertiary break-keep">
          {TEMPORARY_ERROR}
        </p>
      </div>
      <Button
        type="button"
        size="md"
        aria-busy={retrying || undefined}
        onClick={() => {
          if (!retrying) onRetry();
        }}
      >
        다시 시도
      </Button>
      {busyText ? (
        // 늘 두고 글자만 바꿔 읽게(button의 aria-busy는 대부분 읽지 않음)
        <p role="status" className="sr-only">
          {retrying ? busyText : ''}
        </p>
      ) : null}
    </div>
  );
}
