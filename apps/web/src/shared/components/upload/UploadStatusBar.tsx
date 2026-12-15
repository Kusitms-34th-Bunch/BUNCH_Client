'use client';

import { cn } from '@app/design-system';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useReducedMotion } from '@/shared/hooks/useReducedMotion';
import {
  approachFill,
  UPLOAD_FILL_CREEP_MS,
  UPLOAD_FILL_FINISH_MS,
  UPLOAD_STATUS_COLLAPSE_AT,
  UPLOAD_STATUS_EASING,
  UPLOAD_STATUS_IN_AT,
  UPLOAD_STATUS_OUT_AT,
  UPLOAD_STATUS_TIMING,
} from '@/shared/lib/uploadStatusMotion';

// 시간·곡선은 한 곳(uploadStatusMotion)에서 정하고 CSS 변수로 넘김
const motionVars = {
  '--upload-out': `${UPLOAD_STATUS_TIMING.out}ms`,
  '--upload-out-at': `${UPLOAD_STATUS_OUT_AT}ms`,
  '--upload-out-ease': UPLOAD_STATUS_EASING.out,
  '--upload-in': `${UPLOAD_STATUS_TIMING.in}ms`,
  '--upload-in-at': `${UPLOAD_STATUS_IN_AT}ms`,
  '--upload-in-ease': UPLOAD_STATUS_EASING.in,
  '--upload-collapse': `${UPLOAD_STATUS_TIMING.collapse}ms`,
  '--upload-collapse-ease': UPLOAD_STATUS_EASING.collapse,
} as CSSProperties;

/** 상태 줄에 그릴 값. 무엇을 올리는지(사진·번들)는 쓰는 화면이 문구와 진행 값으로 정함 */
export type UploadStatusBarState = {
  /** 새 줄마다 바뀌는 번호. 바뀌면 진행 바를 처음부터 다시 그림 */
  id: number;
  thumbnailUrl: string | undefined;
  /** 올리는 중 문구: 길면 줄이는 앞부분(번치 이름)과 늘 남기는 뒷부분 */
  name: string;
  suffix: string;
  /** 진행 바 값. 모르면 undefined로 값 없는 진행(indeterminate) */
  progress: { now: number; max: number } | undefined;
  /** 진행 바가 늘 다가갈 상한과 동작 줄이기에서 보일 값(0~1) */
  fill: { ceiling: number; value: number };
  /** 끝났으면 결과 문구. `shownAt`(처음 보인 시각)부터 유지 시간이 지나면 접힘 */
  result: { message: string; hint: string | undefined; shownAt: number | undefined } | undefined;
};

type UploadStatusBarProps = {
  /** 없으면 자리를 차지하지 않음 */
  status: UploadStatusBarState | undefined;
  /** 줄 위 여백(화면마다 다름) */
  className?: string;
};

/**
 * 업로드 상태 줄(Figma Upload Status `7721:48135`, 사진함·피드 공통)
 * - 올리는 중: 썸네일 + 「{번치}에 … 업로드 중..」 + 진행 바
 * - 완료: 진행 바가 다 차면 문구가 위로 흐려지며 나가고 결과 문구가 아래에서 올라옴 → `shownAt`을 주면 5초 뒤 높이가 접히며 아래 목록이 올라옴(사진함), 주지 않으면 남음(피드)
 * - 썸네일은 그대로 두고 글자 영역만 바뀜. 글자는 잘라내지 않고 투명도로만 사라지고 나타남(스펙 「문구 교체 디테일」)
 * - 동작 줄이기에서는 이동·높이·진행 바 전환 없이 투명도만 바뀜
 * 스크린 리더 안내(시작·결과)는 쓰는 화면의 live region이 맡음
 */
export function UploadStatusBar({ status, className }: UploadStatusBarProps) {
  const shownAt = status?.result?.shownAt;
  // 접히기 시작한 완료 시각. 화면에 다시 들어와도 완료 시각 기준으로 남은 시간만 기다림
  const [collapsedFor, setCollapsedFor] = useState<number>();
  useEffect(() => {
    if (shownAt === undefined) return;
    const timer = setTimeout(
      () => setCollapsedFor(shownAt),
      Math.max(0, shownAt + UPLOAD_STATUS_COLLAPSE_AT - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [shownAt]);
  const collapsing = shownAt !== undefined && collapsedFor === shownAt;
  const open = status !== undefined && !collapsing;
  const complete = status?.result !== undefined;
  const label = status ? `${status.name}${status.suffix}` : '';

  return (
    // 접힘은 grid 행 1fr→0fr로 높이를 줄여 아래 목록을 끌어올림(motion.md 높이 예외). 나타날 때는 스펙에 모션이 없어 바로 자리를 잡음
    // 동작 줄이기에서는 접히는 동안 높이를 그대로 두고 투명도만 줄인 뒤, 상태가 지워질 때 자리를 비움
    // 접히기 시작하면 보조기기에서도 숨김(결과는 live region이 이미 알림)
    <div
      style={motionVars}
      aria-hidden={!open || undefined}
      inert={!open || undefined}
      className={cn(
        'grid',
        open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
        collapsing &&
          'duration-(--upload-collapse) ease-(--upload-collapse-ease) transition-[grid-template-rows,opacity] motion-reduce:grid-rows-[1fr] motion-reduce:transition-opacity',
      )}
    >
      {/* 문구가 아래 10px에서 올라올 때 잘리지 않도록 넘침은 접히는 동안만 숨김 */}
      <div className={cn('min-h-0', !open && 'overflow-hidden')}>
        {status ? (
          // 줄마다 새로 그려, 완료 문구 중 새로 올리면 진행 바가 거꾸로 줄어들지 않고 처음부터 시작함
          <div key={status.id} className={cn('gap-s5 px-s8 flex items-center', className)}>
            <div className="rounded-r2 border-border-tertiary bg-surface-tertiary size-8.5 shrink-0 overflow-hidden border">
              {status.thumbnailUrl ? (
                // 쉘에서 받은 사진의 blob 주소이거나 이미 받은 썸네일이라 next/image 최적화 대상이 아님
                // oxlint-disable-next-line nextjs/no-img-element
                <img src={status.thumbnailUrl} alt="" className="size-full object-cover" />
              ) : null}
            </div>
            {/* 두 문구를 같은 칸에 겹쳐 두고 투명도·위치만 바꿈 */}
            <div className="grid h-9 min-w-0 flex-1">
              <div
                aria-hidden={complete || undefined}
                className={cn(
                  'gap-s2 flex min-w-0 flex-col py-1 [grid-area:1/1]',
                  complete &&
                    'delay-(--upload-out-at) duration-(--upload-out) ease-(--upload-out-ease) -translate-y-2.5 opacity-0 transition-[opacity,translate] motion-reduce:translate-y-0 motion-reduce:delay-0',
                )}
              >
                {/* 번치 이름이 길면 이름만 줄여 뒷부분(「… 업로드 중..」)은 남김 */}
                <p className="typography-body-4-regular text-text-quaternary flex min-w-0 whitespace-nowrap">
                  <span className="truncate">{status.name}</span>
                  <span className="shrink-0">{status.suffix}</span>
                </p>
                <div
                  role="progressbar"
                  // 보이는 문구는 이름만 줄이려고 두 칸으로 나눠 있어, 이름 계산에서 칸 사이에 공백이 끼지 않게 한 문자열로 줌
                  aria-label={label}
                  aria-valuemin={status.progress ? 0 : undefined}
                  aria-valuemax={status.progress?.max}
                  aria-valuenow={status.progress?.now}
                  className="bg-surface-tertiary h-1 overflow-hidden rounded-full"
                >
                  <UploadFill
                    ceiling={status.fill.ceiling}
                    value={status.fill.value}
                    finishing={complete}
                  />
                </div>
              </div>
              <div
                aria-hidden={!complete || undefined}
                className={cn(
                  'gap-s1 flex min-w-0 flex-col justify-center [grid-area:1/1]',
                  complete
                    ? 'delay-(--upload-in-at) duration-(--upload-in) ease-(--upload-in-ease) translate-y-0 opacity-100 transition-[opacity,translate] motion-reduce:delay-0'
                    : 'translate-y-2.5 opacity-0 motion-reduce:translate-y-0',
                )}
              >
                {status.result ? (
                  <>
                    <p className="typography-body-4-regular text-text-secondary truncate">
                      {status.result.message}
                    </p>
                    {status.result.hint ? (
                      <p className="typography-caption-1-regular text-text-quaternary truncate">
                        {status.result.hint}
                      </p>
                    ) : null}
                  </>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/**
 * 진행 바 채움(#669): 멈추지 않고 상한 쪽으로 늘 다가가고, 실제 진행이 오면 상한만 앞으로 옮김
 * 매 프레임 다시 그리지 않게 transform을 직접 씀. 너비 대신 transform(motion.md 성능), 동작 줄이기에서는 실제 진행만 바로 보임
 */
function UploadFill({
  ceiling,
  value,
  finishing,
}: {
  ceiling: number;
  value: number;
  finishing: boolean;
}) {
  const reduced = useReducedMotion();
  const fillRef = useRef<HTMLDivElement>(null);
  const shown = useRef(0);
  const tau = finishing ? UPLOAD_FILL_FINISH_MS : UPLOAD_FILL_CREEP_MS;
  const paint = () => {
    if (fillRef.current)
      fillRef.current.style.transform = `translateX(${(shown.current - 1) * 100}%)`;
  };

  useEffect(() => {
    if (!reduced) return;
    shown.current = Math.max(shown.current, value);
    paint();
  });

  useEffect(() => {
    if (reduced) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      shown.current = approachFill(shown.current, ceiling, Math.max(0, now - last), tau);
      last = now;
      // 거의 닿으면 상한에 맞추고 멈춤. 상한이 바뀌면 effect가 다시 돎
      if (ceiling - shown.current < 0.001) shown.current = Math.max(shown.current, ceiling);
      paint();
      if (shown.current < ceiling) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [reduced, ceiling, tau]);

  // 막대를 왼쪽으로 밀어 둔 만큼 덜 찬 것으로 보임. 처음은 빈 막대이고 이후 값은 위에서 직접 씀
  return (
    <div
      ref={fillRef}
      className="bg-surface-inversed-lighter h-full rounded-full"
      style={{ transform: 'translateX(-100%)' }}
    />
  );
}
