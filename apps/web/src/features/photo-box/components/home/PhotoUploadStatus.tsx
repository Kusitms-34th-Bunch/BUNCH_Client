'use client';

import { UploadStatusBar } from '@/shared/components/upload/UploadStatusBar';
import { PHOTO_BOX_MESSAGES } from '../../constants/messages';
import {
  isPreparingUpload,
  type UploadStatus,
  uploadFillCeiling,
  uploadFillValue,
} from '../../lib/uploadStatus';

type PhotoUploadStatusProps = {
  /** 이 번치의 업로드 상태. 없으면 자리를 차지하지 않음 */
  status: UploadStatus | undefined;
  bunchName: string;
};

/**
 * 사진함 멤버 칩 아래의 업로드 상태 줄(Figma 사진함_02 Upload Status `7722:48323`·`7722:48484`)
 * - 올리는 중: 「{번치}에 N장 업로드 중..」 + 진행 바(결과가 나온 장수 / 전체), 준비 중은 장수를 몰라 값 없는 진행
 * - 완료: 결과 문구, 한 장이라도 추가됐으면 둘째 줄 「번들을 업로드해보세요.」
 * 모양·모션은 공용 `UploadStatusBar`. 스크린 리더 안내는 화면이 inert가 돼도 들리도록 `PhotoBox`의 live region이 맡음
 */
export function PhotoUploadStatus({ status, bunchName }: PhotoUploadStatusProps) {
  const preparing = isPreparingUpload(status);
  return (
    <UploadStatusBar
      className="pt-s9"
      status={
        status && {
          id: status.id,
          thumbnailUrl: status.thumbnailUrl,
          name: bunchName,
          suffix: preparing
            ? PHOTO_BOX_MESSAGES.uploadStatusPreparingSuffix
            : PHOTO_BOX_MESSAGES.uploadStatusTitleSuffix(status.total),
          // 값은 결과가 나온 장수(막대는 실제 진행보다 조금 앞서 움직임)
          progress: preparing
            ? undefined
            : { now: status.phase === 'complete' ? status.total : status.done, max: status.total },
          fill: { ceiling: uploadFillCeiling(status), value: uploadFillValue(status) },
          result:
            status.phase === 'complete'
              ? {
                  message: status.message,
                  hint: status.withBundleHint
                    ? PHOTO_BOX_MESSAGES.uploadStatusBundleHint
                    : undefined,
                  shownAt: status.shownAt,
                }
              : undefined,
        }
      }
    />
  );
}
