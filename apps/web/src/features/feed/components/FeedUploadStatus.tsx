'use client';

import { UploadStatusBar } from '@/shared/components/upload/UploadStatusBar';
import { FEED_MESSAGES as text } from '../constants/messages';
import { useBundleUpload } from '../hooks/useBundleUpload';

// 업로드 중에는 실제 진행률이 없어(요청 한 번) 끝까지 차지 않고 다가가다가 응답이 오면 채움
const UPLOADING_CEILING = 0.9;

/**
 * 피드 헤더 아래 번들 업로드 상태 줄(Figma 피드_업로드중 `13082:47785`·피드_업로드완료 `13082:48582`, #791)
 * 올리는 중 「{번치}에 번들 업로드 중..」 + 진행 바, 완료 「{번치}에 번들이 업로드 되었어요!」·「친구들과 공유해보세요.」 뒤 접힘
 */
export function FeedUploadStatus() {
  const upload = useBundleUpload();
  const complete = upload?.phase === 'complete';
  const result = upload ? text.bundleUploaded(upload.bunchName) : '';
  const suffix = text.bundleUploadingSuffix(upload?.bunchName ?? '');

  return (
    <>
      {/* 시작·결과를 읽어 줌(늘 마운트해 문구만 바꿈) */}
      <p role="status" className="sr-only">
        {complete ? result : upload ? `${upload.bunchName}${suffix}` : ''}
      </p>
      <UploadStatusBar
        className="pt-padding-p7"
        status={
          upload && {
            id: upload.id,
            thumbnailUrl: upload.thumbnailUrl,
            name: upload.bunchName,
            suffix,
            progress: undefined,
            fill: { ceiling: complete ? 1 : UPLOADING_CEILING, value: complete ? 1 : 0 },
            result: complete
              ? { message: result, hint: text.bundleUploadedHint, shownAt: upload.shownAt }
              : undefined,
          }
        }
      />
    </>
  );
}
