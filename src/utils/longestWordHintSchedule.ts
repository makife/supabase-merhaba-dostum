export const LONGEST_WORD_HINT_SECONDS = [90, 60, 30] as const;

/** Exact timer thresholds prevent a late recovery from replaying stale hints. */
export function longestWordHintSecond(remainingSeconds: number, played: ReadonlySet<number>): number | null {
  return LONGEST_WORD_HINT_SECONDS.find(second => second === remainingSeconds && !played.has(second)) ?? null;
}

export function longestWordHintLetterCount(second: number): number {
  return second === 90 ? 3 : second === 60 ? 4 : second === 30 ? 5 : 0;
}

/** A new grid alone is not a new hint: compare the actual longest word. */
export function shouldShowLongestWordHint(word: string, lastShownWord: string | null): boolean {
  return word.length >= 3 && word !== lastShownWord;
}
