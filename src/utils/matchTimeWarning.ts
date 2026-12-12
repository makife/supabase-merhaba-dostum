export const MATCH_WARNING_SLIDE_MS = 400;
export const MATCH_WARNING_HOLD_MS = 3000;
export const MATCH_WARNING_TOTAL_MS = MATCH_WARNING_SLIDE_MS * 2 + MATCH_WARNING_HOLD_MS;

export function matchWarningPhase(elapsedMs: number) {
  if (elapsedMs < MATCH_WARNING_SLIDE_MS) return "entering";
  if (elapsedMs < MATCH_WARNING_SLIDE_MS + MATCH_WARNING_HOLD_MS) return "holding";
  if (elapsedMs < MATCH_WARNING_TOTAL_MS) return "leaving";
  return "complete";
}