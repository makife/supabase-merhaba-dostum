import { useEffect, useRef, useState } from 'react';
import { MATCH_WARNING_TOTAL_MS } from '@/utils/matchTimeWarning';
import {
  LONGEST_WORD_HINT_SECONDS,
  longestWordHintSecond,
  nextLongestWordHint,
  type LongestWordHint,
} from '@/utils/longestWordHintSchedule';

/** Runs the find-aware, progressive hint at 1:30, 1:00 and 0:30 in each timed match. */
export function useLongestWordHintSchedule(
  remainingSeconds: number,
  active: boolean,
  matchKey: string,
  gridKey: string,
  longestWord: string,
  longestWordFound: boolean,
) {
  const played = useRef(new Set<number>());
  const lastHint = useRef<LongestWordHint | null>(null);
  const [event, setEvent] = useState<{ second: number; gridKey: string; count: number } | null>(null);

  useEffect(() => {
    played.current.clear();
    lastHint.current = null;
    setEvent(null);
  }, [matchKey]);

  useEffect(() => {
    if (!active) {
      setEvent(null);
      // Local rematches can reuse their match key; a fresh 120-second clock is a new match.
      if (remainingSeconds > LONGEST_WORD_HINT_SECONDS[0]) {
        played.current.clear();
        lastHint.current = null;
      }
      return;
    }
    const second = longestWordHintSecond(remainingSeconds, played.current);
    if (second === null) return;
    played.current.add(second);
    const hint = nextLongestWordHint(second, longestWord, longestWordFound, lastHint.current);
    if (!hint) return;
    lastHint.current = hint;
    setEvent({ second, gridKey, count: hint.count });
  }, [remainingSeconds, active, matchKey, gridKey, longestWord, longestWordFound]);

  useEffect(() => {
    if (!event) return;
    const timeout = window.setTimeout(() => {
      setEvent(current => current?.second === event.second ? null : current);
    }, MATCH_WARNING_TOTAL_MS);
    return () => window.clearTimeout(timeout);
  }, [event]);

  return active && event !== null && event.gridKey === gridKey ? event.count : 0;
}
