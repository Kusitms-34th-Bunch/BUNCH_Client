import type { ComponentProps } from 'react';
import { type MultiAnimation } from '@ssgoi/react';
import { type WebAnimation } from '@ssgoi/react/view-transitions';
import type { PageShell } from '@/shared/components/layout/PageShell';

// 나가는 화면은 포커스·보조기술에서 제외(inert)하고 data-page-leaving 표식(AppFrame이 그 화면의 배경 표식을 무시해 상태 바 영역도 함께 전환)
// 중단된 이전 전환에서 돌아오는 DOM은 다시 조작 가능하게 처리
const guardPair = (
  incoming: HTMLElement | undefined,
  outgoing: HTMLElement | undefined,
  track: WebAnimation | undefined,
) => {
  if (incoming) {
    incoming.inert = false;
    delete incoming.dataset.pageLeaving;
    delete incoming.dataset.sheetMoving;
  }
  if (!outgoing || !track) return;
  const wasInert = outgoing.inert;
  const dispose = track.onDispose;
  outgoing.inert = true;
  outgoing.dataset.pageLeaving = '';
  track.onDispose = (context) => {
    dispose?.(context);
    if (!context.owns(outgoing)) return;
    outgoing.inert = wasInert;
    delete outgoing.dataset.pageLeaving;
  };
};
type Playable = { play?: () => void; pause?: () => void; [stop: string]: unknown };
const INTERRUPTS = ['stop', 'cancel', 'pause', 'reverse', 'complete'] as const;
// 첫 재생을 시작 모습에서 멈춰 두고 도착 화면이 그려진 두 프레임 뒤에 이어 감(iOS는 돌아온 피드를 그리기 전에 재생해 첫 프레임이 하얗게 빔, #573)
// 바로 재생 → 멈춤이라 시작 모습(zoom은 재생 때 적용)이 먼저 보임. 그 사이 다른 조작이 오면 이어 가지 않음. ready가 있으면 그것까지 기다림
// hold: 시작 모습을 처음 그리기 전에 부르고, 돌려준 함수는 이어 가기 직전(또는 중단 때) 부름
export const playAfterPaint = (
  animation: Playable,
  ready?: () => Promise<void>,
  hold?: () => () => void,
) => {
  const { play, pause } = animation;
  if (typeof play !== 'function' || typeof pause !== 'function') return;
  let frame = 0;
  let skipped = false;
  let release: (() => void) | undefined;
  const releaseHold = () => {
    release?.();
    release = undefined;
  };
  const skip = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    skipped = true;
    releaseHold();
  };
  animation.play = () => {
    animation.play = play;
    // 첫 재생 뒤의 중단만 셈(멈춰 둔 장면이 나중에 재생하는 경우 이어 가게)
    skipped = false;
    play.call(animation);
    pause.call(animation);
    release = hold?.();
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (!ready || skipped) {
          if (!skipped) {
            releaseHold();
            play.call(animation);
          }
          return;
        }
        // 기다리다 실패해도 재생(멈춘 채 나가는 화면이 inert로 굳지 않게)
        void ready()
          .catch(() => undefined)
          .then(() => {
            if (skipped) return;
            releaseHold();
            play.call(animation);
          });
      });
    });
  };
  for (const name of INTERRUPTS) {
    const original = animation[name];
    if (typeof original !== 'function') continue;
    animation[name] = (...args: unknown[]) => {
      skip();
      return (original as (..._args: unknown[]) => unknown).apply(animation, args);
    };
  }
};
export const guardOutgoing = (animation: MultiAnimation<'out' | 'in'>) => {
  const outgoing = animation.select('out').getMotionTracks()[0];
  guardPair(animation.select('in').getMotionTracks()[0]?.element, outgoing?.element, outgoing);
};
// 도착 사진을 받기 전에 날면 착지 자리가 흰 칸으로 남아(#621) 받고 디코딩할 때까지 기다리는 상한(넘으면 그대로 재생)
// 기다리는 동안 누른 반응이 멈춰 보여 사진 상세 hero(PhotoDetailOverlay READY_LIMIT_MS)와 같은 200ms(번들 상세 zoom 열기도 씀)
export const HERO_IMAGE_WAIT_MS = 200;
const HERO_EXIT_IMAGE = '[data-hero-exit-key] img';
// 떠나는 화면(guardPair가 data-page-leaving 표식)의 사진은 기다리지 않음(상세 → 피드 되돌아가기)
const arriving = (scope: ParentNode | undefined) =>
  [...(scope?.querySelectorAll<HTMLImageElement>(HERO_EXIT_IMAGE) ?? [])].find(
    (image) => !image.closest('[data-page-leaving]'),
  );
/**
 * 도착 화면의 hero 사진(`data-hero-exit-key` 안의 img)을 받아 디코딩할 때까지, 최대 limitMs. 사진이 없으면 바로
 * hero의 들어오는 화면 요소에 사진이 없을 수 있어(브라우저 측정) 문서에서도 찾음. 상세 사진은 한 화면에 하나
 */
export const heroImageReady = (incoming: HTMLElement | undefined, limitMs: number) => {
  const image = arriving(incoming) ?? arriving(document);
  if (!image) return Promise.resolve();
  // 칸에 카드로 이미 받은 사진이 배경으로 깔려 있으면 그 사진의 디코드만 기다림(BundlePhoto placeholderSrc, 보통 바로)
  const placeholder = image
    .closest<HTMLElement>('[data-hero-exit-key]')
    ?.getAttribute('data-hero-placeholder');
  const detailLoaded = () =>
    new Promise<void>((resolve) => {
      if (image.complete) {
        resolve();
        return;
      }
      image.addEventListener('load', () => resolve(), { once: true });
      image.addEventListener('error', () => resolve(), { once: true });
    }).then(() => (image.naturalWidth > 0 ? image.decode().catch(() => undefined) : undefined));
  // 표지를 받지 못하면(만료된 서명 주소 등) 상세 사진을 기다림
  const loaded = placeholder
    ? Object.assign(new Image(), { src: placeholder }).decode().catch(detailLoaded)
    : detailLoaded();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, limitMs);
  });
  return Promise.race([loaded, deadline]).finally(() => clearTimeout(timer));
};
// 다른 전환과 같이 나가는 화면은 전환 동안 inert·나가는 화면 표식(초점·상태 바 배경)
const HERO_COPY = '[data-ssgoi-crossfade]';
const HERO_SOURCE = '[data-hero-enter-key], [data-hero-exit-key]';
// 원본이 img면 SSGOI가 사본 자체를 img로 만들어 사본과 그 안의 img를 함께 찾음
const HERO_COPY_IMAGE = `img${HERO_COPY}, ${HERO_COPY} img`;
/**
 * hero 사본(SSGOI가 카드째 복제) 속 사진을 아직 그리지 못했으면 사본을 숨기고 숨겨진 원본을 그대로 보임(#664)
 * WebKit은 복제한 img를 디코딩 전 한두 프레임 비워, 카드 바탕(회색)만 보이는 깜빡임이 있었음. 다 그리면 되돌림
 */
export const holdHeroCopies = (outgoing: HTMLElement | undefined) => {
  const copies = [...document.querySelectorAll<HTMLElement>(HERO_COPY)].filter(
    (copy) => copy instanceof HTMLImageElement || copy.querySelector('img'),
  );
  if (!outgoing || copies.length === 0) return () => {};
  // 나가는 화면의 출발 요소만 보임(도착 화면의 자리는 그대로 숨겨 두 장이 겹쳐 보이지 않게)
  const sources = [...outgoing.querySelectorAll<HTMLElement>(HERO_SOURCE)].filter(
    (source) => source.style.opacity === '0',
  );
  for (const copy of copies) copy.style.visibility = 'hidden';
  for (const source of sources) source.style.opacity = '';
  return () => {
    for (const copy of copies) copy.style.visibility = '';
    // 그사이 SSGOI가 전환을 정리해 사본이 빠졌으면 원본을 다시 숨기지 않음
    if (!copies.some((copy) => copy.isConnected)) return;
    for (const source of sources) source.style.opacity = '0';
  };
};
const copiesDecoded = (limitMs: number) => {
  const images = [...document.querySelectorAll<HTMLImageElement>(HERO_COPY_IMAGE)];
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, limitMs);
  });
  const decoded = Promise.all(images.map((image) => image.decode().catch(() => undefined)));
  return Promise.race([decoded.then(() => undefined), deadline]).finally(() => clearTimeout(timer));
};
export const guardHero = ({
  animation,
}: {
  animation: MultiAnimation<'shared' | 'out' | 'in'>;
}) => {
  const outgoing = animation.select('out').getMotionTracks()[0];
  const incoming = animation.select('in').getMotionTracks()[0]?.element;
  // guardPair의 떠나는 화면 표식이 먼저여야 heroImageReady가 되돌아가는 상세 사진을 기다리지 않음
  guardPair(incoming, outgoing?.element, outgoing);
  playAfterPaint(
    animation as unknown as Playable,
    () =>
      Promise.all([
        heroImageReady(incoming, HERO_IMAGE_WAIT_MS),
        copiesDecoded(HERO_IMAGE_WAIT_MS),
      ]).then(() => undefined),
    () => holdHeroCopies(outgoing?.element),
  );
};
// zoom 프리셋의 나가는 화면은 경계 id로 찾아 다른 전환과 같은 표식
type ZoomGroup = 'overlay' | 'content' | 'chrome' | 'background' | 'tile';
export const guardZoom =
  (
    opening: boolean,
    behindIds: readonly string[],
    frontId: string,
    // 열 때 상세 첫 사진을 기다림(번치 격자). 말풍선은 상세가 댓글 위치라 사진이 화면 밖이어서 기다리지 않음
    waitPhoto = false,
  ) =>
  ({
    animation,
    context,
  }: {
    animation: MultiAnimation<ZoomGroup>;
    context: { positionedParent: HTMLElement };
  }) => {
    const groups: ZoomGroup[] = ['tile', 'content', 'overlay', 'chrome', 'background'];
    const track = groups.map((group) => animation.select(group).getMotionTracks()[0]).find(Boolean);
    const last = (id: string) =>
      [
        ...context.positionedParent.querySelectorAll<HTMLElement>(
          `[data-ssgoi-transition="${id}"]`,
        ),
      ].at(-1);
    const behind = behindIds.map(last).find(Boolean);
    const front = last(frontId);
    if (opening) guardPair(front, behind, track);
    else guardPair(behind, front, track);
    // 열리고 접히는 상세 화면이 상태 바 뒤까지 함께 커지고 줄어듦(인스타처럼 화면 전체가 카드로, #568)
    // 반경 0인 zoom 전제: 띠 자르기(globals.css data-zoom-band)가 SSGOI 반경 자르기를 덮음
    // 뒤 화면도 자기 색 띠로 상태 바를 덮어 둠(나가는 화면 표식으로 앱 틀 색이 먼저 흰색이 되는 것을 가림, 드릴과 같음)
    if (front && track) attachPushBand(front, track, true);
    if (behind && track) attachPushBand(behind, track);
    // 열 때는 상세 첫 사진의 디코드까지 기다림(hero와 같은 상한): 재생 직후 큰 사진을 처음 그리느라 프레임이 비면
    // 시계는 흘러 앞부분을 건너뛴 채 커진 카드가 튀어나옴(측정은 bunch-home.md 「모션」)
    playAfterPaint(
      animation as unknown as Playable,
      opening && waitPhoto ? () => heroImageReady(front, HERO_IMAGE_WAIT_MS) : undefined,
    );
  };
// AppFrame 상태 바 색 전환(motion-safe duration-150)보다 조금 길게
const SHEET_BAND_HOLD_MS = 200;
type SheetGuard = { timer?: ReturnType<typeof setTimeout>; frame?: number };
// 요소마다 마지막으로 맡은 시트 전환(중단·재사용된 노드에서 이전 전환이 새 전환의 표식을 지우지 않게)
const sheetGuards = new WeakMap<HTMLElement, SheetGuard>();
// 시트 요소의 표식은 모두 guardSheet가 붙인 것이라 통째로 지움
const clearSheetMarks = (element: HTMLElement) => {
  clearTimeout(sheetGuards.get(element)?.timer);
  const frame = sheetGuards.get(element)?.frame;
  if (frame !== undefined) cancelAnimationFrame(frame);
  delete element.dataset.sheetMoving;
  delete element.dataset.sheetArrived;
  delete element.dataset.sheetBand;
  delete element.dataset.appBackground;
  // 화면 이동 띠가 같은 요소에 붙어 있으면 그 띠는 guardPush 정리에 맡김
  if (element.dataset.pushBand === undefined) element.style.removeProperty('box-shadow');
};
// sheet 프리셋은 움직이는 화면(sheet)만 track이라 뒤 화면은 경계 id로 찾아 나가는 화면 표식(상태 바 색 즉시 전환)
// 중단된 이전 전환의 노드가 남아 있을 수 있어 같은 id 중 가장 나중에 붙은 노드 사용
export const guardSheet =
  (opening: boolean, behindId: string) =>
  ({
    animation,
    context,
  }: {
    animation: MultiAnimation<'overlay' | 'sheet' | 'background'>;
    context: { positionedParent: HTMLElement };
  }) => {
    const track = animation.select('sheet').getMotionTracks()[0];
    if (!track) return;
    const sheetElement = track.element;
    // 중단된 이전 전환이 남긴 표식·띠를 지우고 이번 전환을 이 요소의 주인으로 둠
    clearSheetMarks(sheetElement);
    const guard: SheetGuard = {};
    sheetGuards.set(sheetElement, guard);
    const behind = [
      ...context.positionedParent.querySelectorAll<HTMLElement>(
        `[data-ssgoi-transition="${behindId}"]`,
      ),
    ].at(-1);
    if (opening) guardPair(sheetElement, behind, track);
    else guardPair(behind, sheetElement, track);
    // 움직이는 동안 AppFrame이 상태 바 영역 색을 시트 도착에 맞춰 천천히 바꾸도록 표식
    sheetElement.dataset.sheetMoving = '';
    // 올라오는 동안은 상태 바 영역을 뒤 화면 색으로 둠(뒤 화면은 떠나는 화면이라 AppFrame이 무시하므로 시트에 잠시 옮김)
    const keep = opening
      ? behind?.querySelector('[data-app-background]')?.getAttribute('data-app-background')
      : null;
    if (keep) {
      sheetElement.dataset.appBackground = keep;
      // 스프링 멈춤 신호(onDispose)는 보이는 도착보다 1초 넘게 늦어 실제 위치로 판단: 절반을 지나면 배경 색을 300ms에 걸쳐 바꾸기 시작하고
      // 남은 이동이 1px 아래면(도착) 남은 색 전환 없이 바로 맞춤
      let moved = false;
      let farthest = 0;
      const watch = () => {
        const offset = new DOMMatrixReadOnly(getComputedStyle(sheetElement).transform).m42;
        farthest = Math.max(farthest, Math.abs(offset));
        if (moved && Math.abs(offset) < farthest / 2) delete sheetElement.dataset.appBackground;
        if (Math.abs(offset) >= 1) moved = true;
        else if (moved) {
          delete sheetElement.dataset.appBackground;
          delete sheetElement.dataset.sheetMoving;
          sheetElement.dataset.sheetArrived = '';
          return;
        }
        guard.frame = requestAnimationFrame(watch);
      };
      guard.frame = requestAnimationFrame(watch);
    }
    // 시트 위·아래 안전 영역 높이의 흰 띠: 올라오며 상태 바·아래 영역을 덮고 내려가며 뒤 화면 색을 드러냄(iOS 전체 화면 모달처럼)
    // 전환 영역은 넘침을 잘라서 띠가 있는 동안만 위아래로 넓힘(data-sheet-band, AppTransitions 전환 영역 className)
    sheetElement.dataset.sheetBand = '';
    sheetElement.style.boxShadow =
      '0 calc(-1 * var(--safe-area-top, 0px)) 0 var(--color-surface-primary), 0 var(--safe-area-bottom, 0px) 0 var(--color-surface-primary)';
    const dispose = track.onDispose;
    track.onDispose = (disposal) => {
      dispose?.(disposal);
      // 이 요소를 새로 맡은 전환이 있으면 그 표식을 건드리지 않음. 중단됐으면 남긴 표식만 지움
      if (sheetGuards.get(sheetElement) !== guard) return;
      if (!disposal.owns(sheetElement)) {
        clearSheetMarks(sheetElement);
        return;
      }
      if (guard.frame !== undefined) cancelAnimationFrame(guard.frame);
      delete sheetElement.dataset.sheetMoving;
      delete sheetElement.dataset.sheetArrived;
      if (keep) delete sheetElement.dataset.appBackground;
      // 띠는 AppFrame 색 전환(150ms)이 끝난 뒤에 걷음(도착 순간 덜 바뀐 색이 비치지 않게)
      // ponytail: 고정 지연, 전환 시간이 바뀌면 함께 맞춤
      guard.timer = setTimeout(() => {
        if (sheetElement.dataset.pushBand === undefined) {
          sheetElement.style.removeProperty('box-shadow');
        }
        delete sheetElement.dataset.sheetBand;
      }, SHEET_BAND_HOLD_MS);
    };
  };

// 화면 배경 표식 → 상태 바 띠 색(AppFrame이 칠하는 색과 같음, 쉘 로그인 영상은 띠 없음)
type BandBackground = Exclude<
  NonNullable<ComponentProps<typeof PageShell>['data-app-background']>,
  'login-video'
>;
// 키를 PageShell 목록으로 묶어 배경 값이 늘면 typecheck에서 걸림
const BAND_COLORS: Record<BandBackground, string> = {
  'brand-subtle-1': 'var(--color-surface-brand-subtle-1)',
  brand: 'var(--color-primitive-gray-800)',
  secondary: 'var(--color-surface-secondary)',
  'orange-50': 'var(--color-primitive-orange-50)',
  'pink-50': 'var(--color-primitive-pink-50)',
  'green-50': 'var(--color-primitive-green-50)',
};
const bandColorOf = (page: HTMLElement) => {
  const marker = page.matches('[data-app-background]')
    ? page
    : page.querySelector('[data-app-background]');
  const value = marker?.getAttribute('data-app-background');
  if (value === 'login-video') return undefined;
  return (value && BAND_COLORS[value as BandBackground]) || 'var(--color-surface-primary)';
};
// 요소마다 마지막으로 띠를 붙인 전환(중단 뒤 이전 전환의 정리가 새 띠를 지우지 않게)
const pushBands = new WeakMap<HTMLElement, object>();
/**
 * drill·slide 동안 두 화면 위에 상태 바 높이의 자기 색 띠를 붙여 상태 바 영역도 화면과 함께 밀림
 * (AppFrame 색은 띠 아래에서 바뀌어 보이지 않음, 전환 영역은 data-push-band 동안 위로 넓힘)
 */
export const guardPush = (animation: MultiAnimation<'out' | 'in'>) => {
  guardOutgoing(animation);
  for (const track of [
    animation.select('in').getMotionTracks()[0],
    animation.select('out').getMotionTracks()[0],
  ]) {
    if (track) attachPushBand(track.element, track);
  }
};
/**
 * 전환하는 화면 위에 상태 바 높이의 자기 색 띠를 붙이고 끝나면 치움(전환 영역은 data-push-band 동안 위로 넓힘)
 * zoom은 화면 자신에 반경 자르기(clip-path)를 걸어 띠가 잘리므로 data-zoom-band로 위쪽만 넓힘(globals.css)
 */
const attachPushBand = (page: HTMLElement, track: WebAnimation, zoom = false) => {
  const color = bandColorOf(page);
  if (!color) return;
  const owner = {};
  pushBands.set(page, owner);
  page.dataset.pushBand = '';
  if (zoom) page.dataset.zoomBand = '';
  page.style.boxShadow = `0 calc(-1 * var(--safe-area-top, 0px)) 0 ${color}`;
  const dispose = track.onDispose;
  track.onDispose = (context) => {
    dispose?.(context);
    if (pushBands.get(page) !== owner) return;
    pushBands.delete(page);
    delete page.dataset.pushBand;
    delete page.dataset.zoomBand;
    // sheet 띠가 같은 요소에 남아 있으면 그 띠는 sheet 정리에 맡김
    if (page.dataset.sheetBand === undefined) page.style.removeProperty('box-shadow');
  };
};
