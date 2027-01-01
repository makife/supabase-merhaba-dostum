import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWheelTickPlayer } from './wheelTick';

test('every wedge sounds even when multiple wedges pass in one display frame', () => {
  const calls: number[] = [];
  let now = 0;
  const tick = createWheelTickPlayer((_, delay) => calls.push(now + delay), () => true, t => t * 4, 24, 1000);
  for (now = 0; now <= 1000; now += 16) tick(now);
  assert.equal(calls.length, Math.floor(4000 / 24));
  calls.forEach((at, i) => assert.ok(Math.abs(at - (i + 1) * 6) < .01));
});
test('absolute crossings are not lost after complete revolutions or repeated frames', () => {
  let calls = 0;
  const tick = createWheelTickPlayer(() => calls++, () => true, t => t * 3.6, 24, 100);
  tick(0); tick(0); tick(100);
  assert.equal(calls, 15);
});
test('a delayed display frame does not drop wedge sounds', () => {
  let calls = 0;
  const tick = createWheelTickPlayer(() => calls++, () => true, t => t * 4, 24, 1000);
  tick(0); tick(250); tick(500); tick(1000);
  assert.equal(calls, Math.floor(4000 / 24));
});
test('mute skips boundaries and unmute never replays them', () => {
  let enabled = false, calls = 0;
  const tick = createWheelTickPlayer(() => calls++, () => enabled, t => t, 24, 300);
  tick(0);
  enabled = true; tick(100);
  assert.equal(calls, 4);
});
test('slow ending stays aligned and produces no sound after the last boundary', () => {
  const calls: number[] = [];
  let now = 0;
  const tick = createWheelTickPlayer((_, delay) => calls.push(now + delay), () => true,
    t => 120 * (1 - (1 - t / 1000) ** 3), 24, 1000);
  for (now = 0; now <= 1100; now += 10) tick(now);
  assert.equal(calls.length, 5);
  assert.ok(calls[4] - calls[3] > calls[1] - calls[0]);
});
