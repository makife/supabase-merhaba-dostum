import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWheelTickPlayer, WHEEL_TICK_INTERVAL_MS } from './wheelTick';

test('fast boundaries do not overrun the sound pool; slower ticks retain their volume', () => {
  const calls: number[] = [];
  const tick = createWheelTickPlayer(v => calls.push(v), () => true);
  tick(0.33, 0);
  tick(0.32, 16);
  tick(0.31, WHEEL_TICK_INTERVAL_MS - 1);
  tick(0.2, WHEEL_TICK_INTERVAL_MS);
  tick(0.08, 1000);
  assert.deepEqual(calls, [0.33, 0.2, 0.08]);
});

test('sound-off suppresses ticks and switching back on resumes immediately', () => {
  let enabled = false;
  let calls = 0;
  const tick = createWheelTickPlayer(() => calls++, () => enabled);
  tick(0.3, 0);
  assert.equal(calls, 0);
  enabled = true;
  tick(0.3, 16);
  assert.equal(calls, 1);
  enabled = false;
  tick(0.3, 1000);
  assert.equal(calls, 1);
});

test('a new spin starts without inheriting the previous spin throttle', () => {
  let calls = 0;
  const first = createWheelTickPlayer(() => calls++, () => true);
  first(0.3, 1000);
  const second = createWheelTickPlayer(() => calls++, () => true);
  second(0.3, 1001);
  assert.equal(calls, 2);
});

test('default 60ms ticks follow fast and slow boundary crossings without looping between them', () => {
  assert.equal(WHEEL_TICK_INTERVAL_MS, 60);
  const calls: number[] = [];
  const tick = createWheelTickPlayer(() => calls.push(now), () => true);
  let now = 0;
  for (now of [0, 16, 32, 48, 64, 128, 500, 1100, 2000]) tick(0.2, now);
  assert.deepEqual(calls, [0, 64, 128, 500, 1100, 2000]);
});