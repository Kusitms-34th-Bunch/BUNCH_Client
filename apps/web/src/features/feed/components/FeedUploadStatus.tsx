'use client';

import { useEffect, useState } from 'react';
import { UploadStatusBar } from '@/shared/components/upload/UploadStatusBar';
import { UPLOAD_STATUS_COLLAPSE_AT } from '@/shared/lib/uploadStatusMotion';
import { FEED_MESSAGES as text } from '../constants/messages';
import { useBundleUpload } from '../hooks/useBundleUpload';

// 업로드 중에는 실제 진행률이 없어(요청 한 번) 끝까지 차지 않고 다가가다가 응답이 오면 채움
const UPLOADING_CEILING = 0.9;

// 완료 안내를 다 읽힌 줄. 줄은 남아도 다시 들어올 때 같은 문구를 또 읽지 않게 문서 안에 기억
let announcedId: number | undefined;

/**
 * 피드 헤더 아래 번들 업로드 상태 줄(Figma 피드_업로드중 `13082:47785`·피드_업로드완료 `13082:48582`, #791)
 * 올리는 중 「{번치}에 번들 업로드 중..」 + 진행 바, 완료 「{번치}에 번들이 업로드되었어요!」·「함께한 순간이 모였어요.」
 * 누르는 동작 없음. 완료 줄은 접히지 않고 당겨서 새로고침·앱 다시 열기에 사라짐(기능명세서 6.1.1)
 */
export function FeedUploadStatus() {
  const upload = useBundleUpload();
  const complete = upload?.phase === 'complete';
  const result = upload ? text.bundleUploaded(upload.bunchName) : '';
  const suffix = text.bundleUploadingSuffix(upload?.bunchName ?? '');
  const id = upload?.id;
  const [announced, setAnnounced] = useState(() => announcedId);
  // 완료 줄은 접히지 않아, 읽어 주는 문구만 피드가 보인 때부터 사진함 접힘과 같은 시간 뒤 비움(보이는 결과 문구와 겹쳐 읽히지 않게)
  useEffect(() => {
    if (!complete || id === undefined || announced === id) return;
    let timer: number | undefined;
    const start = () => {
      if (timer !== undefined || document.visibilityState !== 'visible') return;
      timer = window.setTimeout(() => {
        announcedId = id;
        setAnnounced(id);
      }, UPLOAD_STATUS_COLLAPSE_AT);
    };
    start();
    document.addEventListener('visibilitychange', start);
    return () => {
      document.removeEventListener('visibilitychange', start);
      window.clearTimeout(timer);
    };
  }, [complete, id, announced]);
  const quiet = complete && announced === id;

  return (
    <>
      {/* 시작·결과를 읽어 줌(늘 마운트해 문구만 바꿈) */}
      <p role="status" className="sr-only">
        {quiet ? '' : complete ? result : upload ? `${upload.bunchName}${suffix}` : ''}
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
              ? { message: result, hint: text.bundleUploadedHint, shownAt: undefined }
              : undefined,
          }
        }
      />
    </>
  );
}
