export const LONGEST_WORD_HINT_SECONDS = [90, 60, 30] as const;

/** Exact timer thresholds prevent a late recovery from replaying stale hints. */
export function longestWordHintSecond(remainingSeconds: number, played: ReadonlySet<number>): number | null {
  return LONGEST_WORD_HINT_SECONDS.find(second => second === remainingSeconds && !played.has(second)) ?? null;
}

export function longestWordHintLetterCount(second: number): number {
  return second === 90 ? 3 : second === 60 ? 4 : second === 30 ? 5 : 0;
}

/** Every threshold reveals the current word, even without a grid replacement. */
export function shouldShowLongestWordHint(word: string): boolean {
  return word.length >= 3;
}

export function shouldPlayLongestWordHintSound(order: number, count: number, played: boolean, animationName: string): boolean {
  return order >= 0 && order < count && !played && animationName === 'match-longest-hint-blink';
}
