import { StatusBar } from 'expo-status-bar';
import { type ComponentRef, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';
import { SPLASH_MODULES } from './modules';
import { hideNativeSplash, onWebReady, reloadCover } from './state';

// 디자이너 Lottie(Splash) 기준: 60fps, 240f(4초) 반복, 모듈이 다 모이는 131.7f
const FPS = 60;
const LOOP_FRAMES = 240;
const ASSEMBLED_FRAME = 132;
const MODULE = 8;
const WORDMARK = { width: 192, height: 48 };
// gray-800. app.json의 네이티브 스플래시 배경과 같아야 이어질 때 티가 안 남
const BACKGROUND = '#191B1F';
const FADE_MS = 300;
const MOVE = Easing.bezier(0.33, 0, 0.15, 1);
const APPEAR = Easing.bezier(0.35, 0, 0.35, 1);
// 네이티브 드라이버는 선형 보간만 하므로 곡선을 점 여러 개로 나눠 넘김
const SAMPLES = 12;

const frameMs = (frames: number) => (frames / FPS) * 1000;

function eased(
  clock: Animated.Value,
  from: number,
  to: number,
  start: number,
  end: number,
  easing: (t: number) => number,
) {
  const inputRange: number[] = [];
  const outputRange: number[] = [];
  for (let step = 0; step <= SAMPLES; step += 1) {
    const t = step / SAMPLES;
    inputRange.push(start + (end - start) * t);
    outputRange.push(from + (to - from) * easing(t));
  }
  return clock.interpolate({ inputRange, outputRange, extrapolate: 'clamp' });
}

// 다시 덮은 스플래시가 걷힐 때를 기다림(이미 걷혔으면 바로 부름). 반환값은 구독 해제
const onReloadCovered = (listener: () => void) => {
  if (!reloadCover.isCovering()) {
    listener();
    return () => {};
  }
  return reloadCover.subscribe((covering) => {
    if (!covering) listener();
  });
};

/**
 * 앱을 켤 때 웹이 뜰 때까지 화면(children)을 덮는 스플래시. 모듈 48개가 날아와 bunch 워드마크가 되는 4초 연출을 반복
 * 웹이 준비되면 그 회차의 조립이 끝난 뒤 페이드로 사라짐. 동작 줄이기면 완성된 워드마크만 보임
 * 웹 프로세스가 끝나 다시 불러오면(`reloadCover`) 처음부터 다시 덮고, 다시 그려지면 같은 방식으로 걷음
 */
export function SplashOverlay({ children }: { children: ReactNode }) {
  const [done, setDone] = useState(false);
  // 흐려지기 시작함: 이때부터 누름은 아래 화면으로(QA 2차 F-3, 사라지는 덮개가 첫 입력을 먹음)
  const [leaving, setLeaving] = useState(false);
  const [still, setStill] = useState<boolean | null>(null);
  // 다시 덮을 때 읽는 동작 줄이기 값(구독을 다시 걸지 않으려고 ref로)
  const stillRef = useRef<boolean | null>(null);
  useEffect(() => {
    stillRef.current = still;
  }, [still]);
  const clock = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(1)).current;
  // 덮은 회차(0은 앱을 켤 때). 다시 불러오면 늘려 연출을 처음부터 다시 돌림
  const [cycle, setCycle] = useState(0);
  const coverRef = useRef<ComponentRef<typeof View>>(null);

  // 다시 덮으면 VoiceOver 초점을 덮개로(아래 화면이 숨겨져 초점이 갈 곳을 잃지 않게, 이전 사진 덮개와 같게)
  useEffect(() => {
    if (cycle === 0) return;
    const frame = requestAnimationFrame(() => {
      if (coverRef.current) AccessibilityInfo.sendAccessibilityEvent(coverRef.current, 'focus');
    });
    return () => cancelAnimationFrame(frame);
  }, [cycle]);

  useEffect(
    () =>
      reloadCover.subscribe((covering) => {
        if (!covering) return;
        // 동작 줄이기면 완성된 워드마크 그대로(0으로 되돌리면 한 프레임 빈 바탕)
        clock.setValue(stillRef.current ? LOOP_FRAMES : 0);
        fade.setValue(1);
        setLeaving(false);
        setDone(false);
        setCycle((current) => current + 1);
      }),
    [clock, fade],
  );

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      // 500ms 대기로 이미 정했으면 늦게 온 결과로 바꾸지 않음(진행 중인 연출이 끊기지 않게)
      .then((value) => setStill((current) => current ?? value))
      .catch(() => setStill(false));
    // 설정 조회가 끝나지 않아도 스플래시에 갇히지 않게 잠시 뒤에는 움직임을 켠 것으로 진행
    const timer = setTimeout(() => setStill((current) => current ?? false), 500);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (still === null) return;
    let loop: Animated.CompositeAnimation | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const startedAt = Date.now();
    if (still) {
      clock.setValue(LOOP_FRAMES);
    } else {
      loop = Animated.loop(
        Animated.timing(clock, {
          toValue: LOOP_FRAMES,
          duration: frameMs(LOOP_FRAMES),
          easing: Easing.linear,
          useNativeDriver: true,
        }),
      );
      loop.start();
    }
    const unsubscribe = (cycle === 0 ? onWebReady : onReloadCovered)(() => {
      // 조립 도중이면 다 모일 때까지 기다린 뒤 반복을 멈추고 사라짐
      const inCycle = still
        ? frameMs(LOOP_FRAMES)
        : (Date.now() - startedAt) % frameMs(LOOP_FRAMES);
      const wait = Math.max(frameMs(ASSEMBLED_FRAME) - inCycle, 0);
      timer = setTimeout(() => {
        loop?.stop();
        setLeaving(true);
        // 걷는 도중 다시 덮이면(setValue) 끝나지 않은 페이드의 콜백이 새 덮개를 지우지 않게
        Animated.timing(fade, { toValue: 0, duration: FADE_MS, useNativeDriver: true }).start(
          ({ finished }) => {
            if (!finished) return;
            setDone(true);
            // 다시 덮은 스플래시가 다 그려져 걷혔을 때만 알림(실패면 오류 화면을 그대로 읽게, 초점 읽기에 끊기지 않게 걷힌 뒤)
            if (cycle > 0 && reloadCover.endedReady())
              AccessibilityInfo.announceForAccessibility('화면을 불러왔어요');
          },
        );
      }, wait);
    });
    return () => {
      unsubscribe();
      clearTimeout(timer);
      loop?.stop();
    };
  }, [still, clock, fade, cycle]);

  const modules = useMemo(
    () =>
      SPLASH_MODULES.map(([fromX, fromY, toX, toY, start, end, shown]) => ({
        translateX: eased(clock, fromX, toX, start, end, MOVE),
        translateY: eased(clock, fromY, toY, start, end, MOVE),
        opacity: eased(clock, 0, 1, start, shown, APPEAR),
      })),
    [clock],
  );

  // 덮는 동안 아래 화면은 보조 기술·UI 테스트에서 숨김(보이지 않는 화면을 읽거나 눌러 입력이 사라지지 않게, iOS·Android)
  const covering = !done && !leaving;
  return (
    <>
      <View
        style={styles.content}
        accessibilityElementsHidden={covering}
        importantForAccessibility={covering ? 'no-hide-descendants' : 'auto'}
      >
        {children}
      </View>
      {done ? null : (
        <Animated.View
          ref={coverRef}
          style={[styles.root, { opacity: fade }]}
          // 같은 색 화면이 덮은 뒤에 네이티브 스플래시를 닫아 깜빡이지 않게
          onLayout={hideNativeSplash}
          // 흐려지기 시작하면 누름·초점을 아래 화면으로
          pointerEvents={leaving ? 'none' : 'auto'}
          accessible={!leaving}
          accessibilityLabel="번치를 불러오는 중"
          accessibilityState={{ busy: true }}
          importantForAccessibility={leaving ? 'no-hide-descendants' : 'yes'}
        >
          {/* 브랜드 파란 바탕이라 상태 바 아이콘을 흰색으로(흐려지기 시작하면 공용 설정으로) */}
          {leaving ? null : <StatusBar style="light" />}
          <View style={styles.wordmark}>
            {modules.map(({ translateX, translateY, opacity }, index) => (
              <Animated.View
                key={index}
                style={[styles.module, { opacity, transform: [{ translateX }, { translateY }] }]}
              />
            ))}
          </View>
        </Animated.View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  content: { flex: 1 },
  root: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: BACKGROUND,
  },
  wordmark: {
    width: WORDMARK.width,
    height: WORDMARK.height,
  },
  module: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: MODULE,
    height: MODULE,
    backgroundColor: '#FFFFFF',
  },
});
