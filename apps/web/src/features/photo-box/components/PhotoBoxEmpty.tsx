import styles from './photoEmptySnap.module.css';

type PhotoBoxEmptyProps = {
  /** `bunch`는 번치에 사진이 하나도 없을 때, `member`는 선택한 멤버의 사진이 없을 때 */
  reason: 'bunch' | 'member';
  /**
   * 기본 문구 대신 쓸 문구. 쓰는 화면이 소유함(번들 사진 고르기는 올리기 버튼이 없어 사진함과 문구가 다름, 기능명세서 4.1.2)
   */
  message?: { title: string; description?: string | undefined } | undefined;
};

const MESSAGES = {
  bunch: '첫 번째 사진을 공유해 보세요',
  member: '첫 사진을 기다리고 있어요!',
} as const;

// 카메라 픽셀(Figma Graphic-05-inversed). 플래시 점만 따로 움직이려고 SVG를 그대로 옮겨 둠(장식이라 낭독 제외)
const CAMERA_PATH =
  'M24 12h8v4h-8zM20 16h4v4h-4zM32 16h4v4h-4zM16 20h40v4h-40zM12 24h4v4h-4zM56 24h4v4h-4zM12 28h4v4h-4zM56 28h4v4h-4zM12 32h4v4h-4zM32 32h8v4h-8zM56 32h4v4h-4zM12 36h4v4h-4zM28 36h4v4h-4zM40 36h4v4h-4zM56 36h4v4h-4zM12 40h4v4h-4zM28 40h4v4h-4zM40 40h4v4h-4zM56 40h4v4h-4zM12 44h4v4h-4zM32 44h8v4h-8zM56 44h4v4h-4zM12 48h4v4h-4zM56 48h4v4h-4zM16 52h40v4h-40z';

function PhotoEmptyIllustration() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width="72"
      height="72"
      viewBox="0 0 72 72"
      className={`${styles.shot} fill-primitive-gray-300 shrink-0`}
    >
      <path d={CAMERA_PATH} />
      <rect x="48" y="28" width="4" height="4" className={styles.flash} />
    </svg>
  );
}

/**
 * 사진 없음 빈 상태(Figma 5991:162448·5878:79966): 일러스트 72×72(나타날 때 찰칵, Figma 9272:52250)와 문구, 간격은 두 경우 모두 16(s8, 선택한 멤버 빈 상태도 번치 빈 상태와 같게 맞춤)
 * 설명 줄은 Figma가 없어 다른 빈 상태(콕한 장소)처럼 제목 아래 4, 13 크기로 둠
 */
export function PhotoBoxEmpty({ reason, message }: PhotoBoxEmptyProps) {
  const title = message?.title ?? MESSAGES[reason];
  const description = message?.description;
  return (
    <div className="gap-s8 flex flex-1 flex-col items-center justify-center">
      <PhotoEmptyIllustration />
      <div className="gap-s2 flex flex-col items-center text-center">
        <p className="typography-body-2-regular text-text-tertiary">{title}</p>
        {description ? (
          <p className="typography-body-4-regular text-text-quaternary break-keep">{description}</p>
        ) : null}
      </div>
    </div>
  );
}
