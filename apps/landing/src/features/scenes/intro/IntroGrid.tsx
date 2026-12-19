import { stagePx, type StageLayout } from '../lib/stage';
import { getGridCells, getGridLines, GRID } from './gridLayout';

// 프로토타입이 선을 긋기 시작하고 끝내는 화면 밖 좌표. 화면 안에서 그려지는 속도가 이 길이로 정해짐
const LINE_REACH = { column: { start: -2000, length: 4900 }, row: { start: -3000, length: 7440 } };
const LINE_WIDTH = 1.5;

// 휴대폰 비율(3:4보다 좁음)에서 주소창이 접혀도 화면에 들어오지 않는 가운데로부터의 거리
const PHONE_REACH = 320;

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

/** 선 그리드 → 면 그리드. 모두 장식이고 시작 상태는 타임라인이 정함 */
export function IntroGrid({ layout }: { layout: StageLayout }) {
  const isOutsidePhone = (left: number, width: number) =>
    layout === 'mobile' &&
    Math.abs(left + width / 2 - GRID.mobile.center.x) - width / 2 > PHONE_REACH;

  return (
    <div data-intro="grid" aria-hidden="true">
      <div
        data-intro="gaps"
        className="bg-primitive-gray-700 absolute top-1/2 left-1/2 h-[200lvh] w-screen -translate-1/2 opacity-0"
      />
      {getGridCells(layout).map(({ left, top, width, height }) => (
        // 움직일 때마다 위치까지 다시 계산하지 않도록 자리와 움직이는 면을 나눔
        <div
          key={`${left}-${top}`}
          className={`absolute ${isOutsidePhone(left, width) ? '[@media(max-aspect-ratio:3/4)]:hidden' : ''}`}
          style={{
            left: stagePx(left),
            top: stagePx(top),
            width: stagePx(width),
            height: stagePx(height),
          }}
        >
          <div data-intro="cell" className="bg-surface-inversed-strong h-full opacity-0" />
        </div>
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
    </div>
  );
}
