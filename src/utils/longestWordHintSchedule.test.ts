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

test('unchanged grids skip later hints; changing the grid enables the next scheduled hint', () => {
  assert.equal(shouldShowLongestWordHint('A|B|C', null), true);
  assert.equal(shouldShowLongestWordHint('A|B|C', 'A|B|C'), false);
  assert.equal(shouldShowLongestWordHint('A|B|Ç', 'A|B|C'), true);
  assert.equal(shouldShowLongestWordHint('A|B|Ç', 'A|B|Ç'), false);
  // A new match/player starts with no previously shown grid.
  assert.equal(shouldShowLongestWordHint('A|B|C', null), true);
});
