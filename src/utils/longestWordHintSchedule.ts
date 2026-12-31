export const LONGEST_WORD_HINT_SECONDS = [90, 60, 30] as const;

export type LongestWordHint = { word: string; count: number };

/** Exact timer thresholds prevent a late recovery from replaying stale hints. */
export function longestWordHintSecond(remainingSeconds: number, played: ReadonlySet<number>): number | null {
  return LONGEST_WORD_HINT_SECONDS.find(second => second === remainingSeconds && !played.has(second)) ?? null;
}

export function shouldShowLongestWordHint(word: string): boolean {
  return word.length >= 3;
}

/**
 * A newly formed longest word restarts at three letters. An unfound, unchanged
 * word progresses by one letter; an already-found unchanged word needs no hint.
 */
export function nextLongestWordHint(
  second: number,
  word: string,
  longestWordFound: boolean,
  previous: LongestWordHint | null,
): LongestWordHint | null {
  if (!(LONGEST_WORD_HINT_SECONDS as readonly number[]).includes(second) || !shouldShowLongestWordHint(word)) return null;
  if (!previous || previous.word !== word) return { word, count: 3 };
  if (longestWordFound) return null;
  return { word, count: Math.min(5, previous.count + 1) };
}

export function shouldPlayLongestWordHintSound(order: number, count: number, played: boolean, animationName: string): boolean {
  return order >= 0 && order < count && !played && animationName === 'match-longest-hint-blink';
}
