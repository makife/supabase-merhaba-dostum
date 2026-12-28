import { MATCH_WARNING_SLIDE_MS, MATCH_WARNING_HOLD_MS } from '@/utils/matchTimeWarning';
import { useRef } from 'react';
import { shouldPlayLongestWordHintSound } from '@/utils/longestWordHintSchedule';

/** Drawn over a tile without changing selection, hitboxes or joker highlights. */
export default function MatchLongestWordHint({ order, count = 3, onStart }: { order: number; count?: number; onStart?: () => void }) {
  const sounded = useRef(false);
  if (order < 0 || order >= count) return null;
  return <span className="match-longest-hint" aria-hidden="true" data-testid={`longest-word-hint-${order + 1}`}
    onAnimationStart={event => {
      if (event.target !== event.currentTarget || !shouldPlayLongestWordHintSound(order, count, sounded.current, event.animationName)) return;
      sounded.current = true;
      onStart?.();
    }}
    style={{ animationDelay: `${MATCH_WARNING_SLIDE_MS + order * MATCH_WARNING_HOLD_MS / count}ms`,
      animationDuration: `${MATCH_WARNING_HOLD_MS / count}ms` }} />;
}