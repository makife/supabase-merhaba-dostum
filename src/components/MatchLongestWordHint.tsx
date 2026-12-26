import { MATCH_WARNING_SLIDE_MS, MATCH_WARNING_HOLD_MS } from '@/utils/matchTimeWarning';

/** Drawn over a tile without changing selection, hitboxes or joker highlights. */
export default function MatchLongestWordHint({ order }: { order: number }) {
  if (order < 0 || order > 2) return null;
  return <span className="match-longest-hint" aria-hidden="true" data-testid={`longest-word-hint-${order + 1}`}
    style={{ animationDelay: `${MATCH_WARNING_SLIDE_MS + order * MATCH_WARNING_HOLD_MS / 3}ms`,
      animationDuration: `${MATCH_WARNING_HOLD_MS / 3}ms` }} />;
}