import { test } from 'node:test';
import assert from 'node:assert/strict';
import { immediateJokerChange } from './immediateJokerChange';

test('letters change immediately even while the inventory response is pending', async () => {
  const events: string[] = [];
  let confirm!: (saved: boolean) => void;
  const result = immediateJokerChange({
    apply: () => events.push('letters'),
    persist: () => { events.push('save'); return new Promise(resolve => { confirm = resolve; }); },
    effect: () => Promise.resolve(), rollback: () => events.push('rollback'),
    finish: () => events.push('unlocked'), isCurrent: () => true,
  });
  assert.deepEqual(events, ['letters', 'save']);
  confirm(true);
  assert.equal(await result, true);
  assert.deepEqual(events, ['letters', 'save', 'unlocked']);
});

test('failed inventory reservation restores letters before unlocking input', async () => {
  const events: string[] = [];
  assert.equal(await immediateJokerChange({
    apply: () => events.push('letters'), persist: async () => false,
    effect: () => Promise.resolve(), rollback: () => events.push('old letters and bonuses'),
    finish: () => events.push('unlocked'), isCurrent: () => true,
  }), false);
  assert.deepEqual(events, ['letters', 'old letters and bonuses', 'unlocked']);
});

test('failed network calls also roll back, but stale room responses never change a new match', async () => {
  for (const current of [true, false]) {
    const events: string[] = [];
    assert.equal(await immediateJokerChange({
      apply: () => events.push('letters'), persist: async () => { throw new Error('offline'); },
      effect: () => Promise.resolve(), rollback: () => events.push('rollback'),
      finish: () => events.push('unlocked'), isCurrent: () => current,
    }), false);
    assert.deepEqual(events, current ? ['letters', 'rollback', 'unlocked'] : ['letters']);
  }
});

test('a fast reservation still preserves the 500ms visual effect before unlocking', async () => {
  let endEffect!: () => void;
  let unlocked = false;
  const result = immediateJokerChange({
    apply: () => {}, persist: async () => true,
    effect: () => new Promise(resolve => { endEffect = resolve; }),
    rollback: () => assert.fail('successful use must not roll back'),
    finish: () => { unlocked = true; }, isCurrent: () => true,
  });
  await Promise.resolve();
  assert.equal(unlocked, false);
  endEffect();
  assert.equal(await result, true);
  assert.equal(unlocked, true);
});