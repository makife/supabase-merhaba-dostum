import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { LONGEST_WORD_HINT_SECONDS, longestWordHintSecond } from './longestWordHintSchedule';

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
