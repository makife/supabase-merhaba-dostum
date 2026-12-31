import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  LONGEST_WORD_HINT_SECONDS,
  longestWordHintSecond,
  nextLongestWordHint,
  shouldShowLongestWordHint,
  shouldPlayLongestWordHintSound,
  type LongestWordHint,
} from './longestWordHintSchedule';

describe('longest word hint schedule', () => {
  test('offers 1:30, 1:00 and 0:30 once each', () => {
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

test('the first hint at 1:30 reveals three letters', () => {
  assert.deepEqual(nextLongestWordHint(90, 'KİTAP', false, null), { word: 'KİTAP', count: 3 });
});

test('a found, unchanged longest word does not glow again at 1:00 or 0:30', () => {
  const first = nextLongestWordHint(90, 'KİTAP', false, null);
  assert.equal(nextLongestWordHint(60, 'KİTAP', true, first), null);
  assert.equal(nextLongestWordHint(30, 'KİTAP', true, first), null);
});

test('after a find, each new longest word from Değiştir restarts at three letters', () => {
  const first = nextLongestWordHint(90, 'KİTAP', false, null);
  const second = nextLongestWordHint(60, 'ÇITAN', false, first);
  assert.deepEqual(second, { word: 'ÇITAN', count: 3 });
  assert.deepEqual(nextLongestWordHint(30, 'KALEM', false, second), { word: 'KALEM', count: 3 });
});

test('a newly formed word gets three letters even if it was also found, then stays silent', () => {
  const first = nextLongestWordHint(90, 'KİTAP', false, null);
  const second = nextLongestWordHint(60, 'ÇITAN', true, first);
  assert.deepEqual(second, { word: 'ÇITAN', count: 3 });
  assert.equal(nextLongestWordHint(30, 'ÇITAN', true, second), null);
});

test('an unfound, unchanged word progresses through three, four and five letters', () => {
  let previous: LongestWordHint | null = null;
  const counts = [90, 60, 30].map(second => {
    previous = nextLongestWordHint(second, 'KİTAP', false, previous);
    return previous?.count;
  });
  assert.deepEqual(counts, [3, 4, 5]);
});

test('an unfound replacement progresses from its own three-letter hint', () => {
  const first = nextLongestWordHint(90, 'KİTAP', false, null);
  const replacement = nextLongestWordHint(60, 'ÇITAN', false, first);
  assert.equal(replacement?.count, 3);
  assert.equal(nextLongestWordHint(30, 'ÇITAN', false, replacement)?.count, 4);
});

test('no formable word or non-threshold second produces no hint', () => {
  assert.equal(shouldShowLongestWordHint(''), false);
  assert.equal(nextLongestWordHint(60, '', false, null), null);
  assert.equal(nextLongestWordHint(20, 'KİTAP', false, null), null);
});

test('each revealed letter plays one ding for three, four and five-letter hints', () => {
  for (const count of [3, 4, 5]) {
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
