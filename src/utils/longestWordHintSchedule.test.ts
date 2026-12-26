import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { LONGEST_WORD_HINT_SECONDS, longestWordHintSecond, longestWordHintLetterCount, shouldShowLongestWordHint } from './longestWordHintSchedule';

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

test('the first hint shows but unchanged longest words never repeat, even after grid replacement', () => {
  assert.equal(shouldShowLongestWordHint('KİTAP', null), true);
  assert.equal(shouldShowLongestWordHint('KİTAP', 'KİTAP'), false);
});

test('changed longest words enable four then five letters, including equal-length words', () => {
  assert.equal(shouldShowLongestWordHint('ÇITAN', 'KİTAP'), true);
  assert.equal(longestWordHintLetterCount(60), 4);
  assert.equal(shouldShowLongestWordHint('ÇITAN', 'ÇITAN'), false);
  assert.equal(shouldShowLongestWordHint('ÇATIK', 'ÇITAN'), true);
  assert.equal(longestWordHintLetterCount(30), 5);
});

test('a skipped 1:00 hint leaves the last shown word for the 0:30 comparison', () => {
  const lastShownWord = 'KİTAP';
  assert.equal(shouldShowLongestWordHint('KİTAP', lastShownWord), false);
  assert.equal(shouldShowLongestWordHint('ÇITAN', lastShownWord), true);
});

test('no formable word produces no hint and a new match can show the same word again', () => {
  assert.equal(shouldShowLongestWordHint('', null), false);
  assert.equal(shouldShowLongestWordHint('KİTAP', null), true);
});
