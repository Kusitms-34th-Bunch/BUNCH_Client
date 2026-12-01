import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createReloadCover } from './reload-cover.ts';

// 타이머를 손으로 돌리는 시계
const manualClock = () => {
  let pending = null;
  return {
    setTimer: (run) => {
      pending = run;
      return 1;
    },
    clearTimer: () => {
      pending = null;
    },
    fire: () => pending?.(),
  };
};

test('덮으면 알리고, 다시 그린 신호에 한 번만 걷는다', () => {
  const clock = manualClock();
  const cover = createReloadCover({ fallbackMs: 10_000, ...clock });
  const events = [];
  cover.subscribe((covering) => events.push(covering));

  cover.show();
  cover.end('ready');
  cover.end('ready');

  assert.deepEqual(events, [true, false]);
  assert.equal(cover.isCovering(), false);
});

test('다시 그린 신호가 오지 않아도 안전장치 시간에 걷는다', () => {
  const clock = manualClock();
  const cover = createReloadCover({ fallbackMs: 10_000, ...clock });

  cover.show();
  clock.fire();

  assert.equal(cover.isCovering(), false);
});

test('걷은 뒤에는 남은 안전장치가 다음 덮개를 걷지 않는다', () => {
  const clock = manualClock();
  const cover = createReloadCover({ fallbackMs: 10_000, ...clock });

  cover.show();
  cover.end('ready');
  clock.fire();
  cover.show();

  assert.equal(cover.isCovering(), true);
});

test('덮지 않았을 때의 신호(평소 화면 이동의 appReady)는 아무것도 하지 않는다', () => {
  const cover = createReloadCover({ fallbackMs: 10_000, ...manualClock() });
  const events = [];
  cover.subscribe((covering) => events.push(covering));

  cover.end('ready');

  assert.deepEqual(events, []);
});

test('다시 그린 신호로 걷혔을 때만 다 불러왔다고 본다(실패·안전장치는 아님)', () => {
  const clock = manualClock();
  const cover = createReloadCover({ fallbackMs: 10_000, ...clock });

  cover.show();
  cover.end('ready');
  assert.equal(cover.endedReady(), true);

  cover.show();
  cover.end('failed');
  assert.equal(cover.endedReady(), false);

  cover.show();
  clock.fire();
  assert.equal(cover.endedReady(), false);
});
