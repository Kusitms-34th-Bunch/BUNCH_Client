import { HStack, Image, ProgressView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityHidden,
  accessibilityLabel,
  aspectRatio,
  clipShape,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  monospacedDigit,
  padding,
  privacySensitive,
  progressViewStyle,
  resizable,
  scaleEffect,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { createLiveActivity, type LiveActivityEnvironment } from 'expo-widgets';

/** 사진함 업로드 Live Activity가 받는 값(여러 묶음을 합친 진행) */
export type UploadActivityProps = {
  total: number;
  settled: number;
  failed: number;
  finished: boolean;
  /** 위젯 폴더(App Group)에 둔 썸네일 file:// 경로. 없으면 사진 기호 */
  thumbnail?: string;
  /** 위젯 폴더에 둔 앱 표시(앱 아이콘) file:// 경로. 없으면 비움 */
  appMark?: string;
};

/**
 * 다이나믹 아일랜드·잠금 화면 레이아웃(Figma 「사진 업로드 Live Activity (초안)」 9737:51913, #660)
 * 확장 안의 JS 런타임이 이 함수만 따로 실행하므로 쓰는 값은 모두 함수 안에 둠
 * 앱이 멈춰 갱신이 끊기면(`isStale`) 멈춘 숫자 대신 「올리는 중」으로 보임
 */
function UploadActivity(props: UploadActivityProps, environment: LiveActivityEnvironment) {
  'widget';
  // 강조색만 디자인 토큰 값(확장은 CSS 변수를 못 읽어 값으로): bunch-400, icon-success, system-fail-text
  // 진행 색은 검은 아일랜드·어두운 잠금 화면에서 또렷하게 한 단계 밝은 bunch-400(500은 대비 약 3.4:1로 가라앉음)
  const brand = '#777ff2';
  const success = '#26e26a';
  const fail = '#f04d29';
  // 바탕은 칠하지 않아 시스템 기본, 글자도 시스템 기본 색이라 바탕에 맞춰 바뀜(#675). 실패 색만 고정
  const primary = { type: 'hierarchical', style: 'primary' } as const;
  const secondary = { type: 'hierarchical', style: 'secondary' } as const;

  const stale = environment.isStale === true && !props.finished;
  const ratio = props.total > 0 ? props.settled / props.total : 0;
  const title = props.finished
    ? props.failed > 0
      ? `${props.failed}장 못 올렸어요`
      : `${props.total}장 올렸어요`
    : '사진함에 올리는 중';
  // 진행 중은 숫자만: 앱을 떠나 멈추면 가공 전 사진은 돌아와야 이어져 「계속 올린다」고 하지 않음(결정 기록 033)
  const detail = stale
    ? '앱으로 돌아오면 이어서 보여요'
    : props.finished
      ? props.failed > 0
        ? '사진함에서 다시 시도할 수 있어요'
        : '사진함에 들어갔어요'
      : `${props.total}장 중 ${props.settled}장`;
  // 실패 빨강은 늘 검은 아일랜드에서만. 잠금 화면 카드는 바탕이 밝게 그려지는 OS에서도 읽히게 시스템 글자색(문구로 실패 전달)
  const titleColor = props.finished && props.failed > 0 ? fail : primary;
  // VoiceOver: 진행 원·기호 대신 읽을 문구(숫자 「5/12」를 슬래시로 읽지 않게)
  // 응답받은 수(settled)에는 실패도 들어 있어 올린 수와 실패 수를 나눠 읽음
  const uploaded = props.settled - props.failed;
  const progressLabel = stale
    ? detail
    : `${props.total}장 중 ${uploaded}장 올림${props.failed > 0 ? `, ${props.failed}장 실패` : ''}`;
  const statusLabel = props.finished ? title : progressLabel;

  // compact는 원형(Figma 24px·반지름 12), 나머지는 둥근 사각(36px·반지름 8)
  const thumbnail = (size: number, round = false) =>
    props.thumbnail ? (
      <Image
        uiImage={props.thumbnail}
        // 원본 크기 사진을 칸에 맞게 줄이고 비율을 지킨 채 채운 뒤 넘치는 부분만 자름
        modifiers={[
          resizable(),
          aspectRatio({ contentMode: 'fill' }),
          frame({ width: size, height: size }),
          round ? clipShape('circle') : clipShape('roundedRectangle', 8),
          accessibilityHidden(true),
          // 잠긴 기기에서는 사진을 가림(잠금을 풀지 않은 사람이 보지 않게)
          privacySensitive(true),
        ]}
      />
    ) : (
      <Image
        systemName="photo.on.rectangle"
        modifiers={[
          frame({ width: size, height: size }),
          foregroundStyle(secondary),
          accessibilityHidden(true),
        ]}
      />
    );
  // 오래돼도 마지막 진행은 원·막대 모두 그대로 두고 글만 바꿈
  // 작은 꽉 찬 원(Figma compact·minimal). 원형 Gauge는 잠금 화면 위젯용 고정 크기라 줄지 않아, 위젯에서 같은 원으로 그려지는 원형 진행으로 그림
  // labelled: false면 옆 글이 같은 진행을 이미 읽어 원은 읽지 않음(compact)
  const ring = (size: number, labelled = true) => (
    <ProgressView
      value={ratio}
      modifiers={[
        progressViewStyle('circular'),
        tint(brand),
        frame({ width: size, height: size }),
        labelled ? accessibilityLabel(progressLabel) : accessibilityHidden(true),
      ]}
    />
  );
  const appMark = (size: number) =>
    props.appMark ? (
      <Image
        uiImage={props.appMark}
        modifiers={[
          resizable(),
          frame({ width: size, height: size }),
          clipShape('roundedRectangle', 7),
          accessibilityHidden(true),
        ]}
      />
    ) : null;
  const status = props.finished ? (
    props.failed > 0 ? (
      <Image
        systemName="exclamationmark.circle.fill"
        color={fail}
        modifiers={[accessibilityLabel(statusLabel)]}
      />
    ) : (
      <Image systemName="checkmark" color={success} modifiers={[accessibilityLabel(statusLabel)]} />
    )
  ) : (
    ring(20)
  );
  // Figma 진행 바 높이 6px: 위젯의 선형 진행(약 4pt)을 세로로 1.5배
  const bar = (
    <ProgressView
      value={props.finished ? 1 : ratio}
      modifiers={[
        progressViewStyle('linear'),
        scaleEffect({ x: 1, y: 1.5 }),
        tint(props.finished && props.failed > 0 ? fail : brand),
        // 같은 진행을 글로 이미 읽으므로 막대는 읽지 않음
        accessibilityHidden(true),
      ]}
    />
  );
  const texts = (
    <VStack alignment="leading" spacing={2}>
      <Text
        modifiers={[font({ size: 14, weight: 'semibold' }), foregroundStyle(primary), lineLimit(1)]}
      >
        {title}
      </Text>
      <Text
        modifiers={[
          font({ size: 12 }),
          foregroundStyle(secondary),
          monospacedDigit(),
          lineLimit(1),
        ]}
      >
        {detail}
      </Text>
    </VStack>
  );

  // 끝난 뒤 compact(Figma): 「12장 올렸어요 ✓」, 일부 실패는 빨간 「2장 못 올렸어요」
  const finishedCompact = (
    <HStack spacing={6}>
      <Text
        modifiers={[
          font({ size: 13, weight: 'semibold' }),
          foregroundStyle(titleColor),
          lineLimit(1),
          accessibilityLabel(statusLabel),
        ]}
      >
        {title}
      </Text>
      {props.failed > 0 ? null : (
        <Image systemName="checkmark" color={success} modifiers={[accessibilityHidden(true)]} />
      )}
    </HStack>
  );

  // 잠금 화면·펼친 아일랜드(Figma): 왼쪽 앱 표시, 가운데 글, 오른쪽 사진, 아래 막대(진행 원 없음)
  const row = (
    <HStack spacing={10}>
      {appMark(28)}
      {texts}
      <Spacer />
      {thumbnail(36)}
    </HStack>
  );
  // 잠금 화면 카드는 시스템이 여백을 주지 않아 Figma 카드 안쪽 여백 16px을 직접 둠. 바탕은 칠하지 않아 시스템 재질
  return {
    banner: (
      <VStack spacing={12} modifiers={[padding({ all: 16 })]}>
        {row}
        {props.finished ? null : bar}
      </VStack>
    ),
    compactLeading: thumbnail(24, true),
    compactTrailing: props.finished ? (
      finishedCompact
    ) : (
      <HStack spacing={6}>
        <Text
          modifiers={[
            font({ size: 13, weight: 'semibold' }),
            foregroundStyle(primary),
            monospacedDigit(),
            accessibilityLabel(progressLabel),
          ]}
        >
          {stale ? '…' : `${props.settled}/${props.total}`}
        </Text>
        {ring(20, false)}
      </HStack>
    ),
    minimal: props.finished ? status : ring(22),
    // 펼친 아일랜드도 「앱 표시 | 글 | 사진」 한 줄과 막대를 아래 영역에 함께 둠
    // 양옆 영역은 카메라 옆(위), 가운데는 카메라 아래라 나눠 두면 한 줄로 맞지 않음(시뮬레이터 확인)
    // 아일랜드 아래 모서리가 크게 둥글어 막대 끝이 잘리지 않게 옆·아래 여백을 둠
    // 위는 카메라 자리라 줄일 수 없어 아래 여백을 넉넉히 둬 위아래 간격을 맞춤
    expandedBottom: (
      <VStack spacing={10} modifiers={[padding({ horizontal: 8, bottom: 14 })]}>
        {row}
        {props.finished ? null : bar}
      </VStack>
    ),
  };
}

export default createLiveActivity<UploadActivityProps>('PhotoUpload', UploadActivity);
