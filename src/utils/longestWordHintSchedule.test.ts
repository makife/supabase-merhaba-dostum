import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { LONGEST_WORD_HINT_SECONDS, longestWordHintSecond, longestWordHintLetterCount, shouldShowLongestWordHint, shouldPlayLongestWordHintSound } from './longestWordHintSchedule';

describe('longest word hint schedule', () => {
  test('shows at 1:30, 1:00 and 0:30, each only once', () => {
    const played = new Set<number>();
    assert.deepEqual(LONGEST_WORD_HINT_SECONDS, [90, 60, 30]);
    for (const second of LONGEST_WORD_HINT_SECONDS) {
      assert.equal(longestWordHintSecond(second, played), second);
      played.add(second);
      assert.equal(longestWordHintSecond(second, played), null);
    }
  });

  test('does not replay a hint on adjacent seconds or a late timer recovery', () => {
    const played = new Set<number>();
    for (const second of [120, 91, 89, 61, 59, 45, 31, 29, 0]) {
      assert.equal(longestWordHintSecond(second, played), null);
    }
  });
});

test('1:30 reveals three letters, 1:00 four and 0:30 five', () => {
  assert.equal(longestWordHintLetterCount(90), 3);
  assert.equal(longestWordHintLetterCount(60), 4);
  assert.equal(longestWordHintLetterCount(30), 5);
  assert.equal(longestWordHintLetterCount(20), 0);
});

test('each later threshold still reveals more letters after the earlier hint has played', () => {
  const played = new Set<number>();
  const counts = [90, 60, 30].map(second => {
    const next = longestWordHintSecond(second, played);
    assert.notEqual(next, null);
    played.add(next!);
    return longestWordHintLetterCount(next!);
  });
  assert.deepEqual(counts, [3, 4, 5]);
  assert.equal(longestWordHintSecond(30, played), null);
});

test('without Değiştir the same word reveals three, four and five letters', () => {
  const played = new Set<number>();
  const counts = [90, 60, 30].map(second => {
    const threshold = longestWordHintSecond(second, played);
    assert.notEqual(threshold, null);
    played.add(threshold!);
    return shouldShowLongestWordHint('KİTAP') ? longestWordHintLetterCount(threshold!) : 0;
  });
  assert.deepEqual(counts, [3, 4, 5]);
});

test('after Değiştir each threshold accepts the current longest word', () => {
  for (const word of ['KİTAP', 'ÇITAN', 'ÇATIK']) {
    assert.equal(shouldShowLongestWordHint(word), true);
  }
});

test('no formable word produces no hint and a new match can show the same word again', () => {
  assert.equal(shouldShowLongestWordHint(''), false);
  assert.equal(shouldShowLongestWordHint('KİTAP'), true);
});

test('each revealed letter plays one ding, with three, four and five sounds at the three thresholds', () => {
  for (const second of [90, 60, 30]) {
    const count = longestWordHintLetterCount(second);
    const played = new Set<number>();
    let sounds = 0;
    for (let repetition = 0; repetition < 2; repetition++) {
      for (let order = -1; order <= count; order++) {
        if (shouldPlayLongestWordHintSound(order, count, played.has(order), 'match-longest-hint-blink')) {
          sounds++;
          played.add(order);
        }
      }
    }
    assert.equal(sounds, count);
  }
});

test('unrelated animations do not trigger the hint sound; a new hint can play again', () => {
  assert.equal(shouldPlayLongestWordHintSound(0, 3, false, 'other-animation'), false);
  assert.equal(shouldPlayLongestWordHintSound(0, 3, true, 'match-longest-hint-blink'), false);
  assert.equal(shouldPlayLongestWordHintSound(0, 3, false, 'match-longest-hint-blink'), true);
});
