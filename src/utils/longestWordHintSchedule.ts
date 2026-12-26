export const LONGEST_WORD_HINT_SECONDS = [90, 60, 30] as const;

/** Exact timer thresholds prevent a late recovery from replaying stale hints. */
export function longestWordHintSecond(remainingSeconds: number, played: ReadonlySet<number>): number | null {
  return LONGEST_WORD_HINT_SECONDS.find(second => second === remainingSeconds && !played.has(second)) ?? null;
}
