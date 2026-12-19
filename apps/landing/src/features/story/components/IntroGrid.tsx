import Image from 'next/image';
import introPhoto from '../assets/intro/photo.webp';
import { getGridCells, getGridLines, GRID } from '../lib/introGrid';
import { stagePx, type StageLayout } from '../lib/stage';

// 프로토타입이 선을 긋기 시작하고 끝내는 화면 밖 좌표. 화면 안에서 그려지는 속도가 이 길이로 정해짐
const LINE_REACH = { column: { start: -2000, length: 4900 }, row: { start: -3000, length: 7440 } };
const LINE_WIDTH = 1.5;

const getLineStyle = (axis: 'column' | 'row', position: number) => {
  const { start, length } = LINE_REACH[axis];
  const across = stagePx(position - LINE_WIDTH / 2);

  return axis === 'column'
    ? {
        left: across,
        top: stagePx(start),
        width: stagePx(LINE_WIDTH),
        height: stagePx(length),
        transformOrigin: 'top',
      }
    : {
        left: stagePx(start),
        top: across,
        width: stagePx(length),
        height: stagePx(LINE_WIDTH),
        transformOrigin: 'left',
      };
};

/** 선 그리드 → 면 그리드 → 사진. 모두 장식이고 시작 상태는 타임라인이 정함 */
export function IntroGrid({ layout }: { layout: StageLayout }) {
  const { cellRadius, photo } = GRID[layout];

  return (
    <div aria-hidden="true">
      <div
        data-intro="gaps"
        className="bg-primitive-gray-700 absolute top-1/2 left-1/2 h-[200lvh] w-screen -translate-1/2 opacity-0"
      />
      {getGridCells(layout).map(({ left, top, width, height }) => (
        <div
          key={`${left}-${top}`}
          data-intro="cell"
          className="bg-surface-inversed-strong absolute opacity-0"
          style={{
            left: stagePx(left),
            top: stagePx(top),
            width: stagePx(width),
            height: stagePx(height),
            borderRadius: `calc(var(--roundness, 0) * ${stagePx(cellRadius)})`,
          }}
        />
      ))}
      <div data-intro="lines">
        {getGridLines(layout).map(({ axis, position }) => (
          <div
            key={`${axis}-${position}`}
            data-intro="line"
            className="bg-primitive-gray-700 absolute"
            style={getLineStyle(axis, position)}
          />
        ))}
      </div>
      <div
        data-intro="photo"
        className="absolute overflow-hidden opacity-0"
        style={{
          left: stagePx(photo.end.x),
          top: stagePx(photo.end.y),
          width: stagePx(photo.end.size),
          height: stagePx(photo.end.size),
          // 크기를 transform으로 바꾸므로 모서리는 배율만큼 나눠 화면에서 같은 크기로 유지
          borderRadius: `calc(${stagePx(cellRadius)} / var(--photo-scale, 1))`,
          boxShadow: `0 ${stagePx(30)} ${stagePx(60)} rgb(0 0 0 / calc(var(--lift, 0) * 40%))`,
        }}
      >
        {/* 크기를 줄여 받으면 브라우저가 다시 줄여 흐려지므로 저장한 크기 그대로 받음 */}
        <Image src={introPhoto} alt="" fill unoptimized className="object-cover" />
      </div>
    </div>
  );
}
