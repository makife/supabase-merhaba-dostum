import { useEffect, useRef, useState } from 'react';
import { MATCH_WARNING_TOTAL_MS } from '@/utils/matchTimeWarning';
import { LONGEST_WORD_HINT_SECONDS, longestWordHintSecond } from '@/utils/longestWordHintSchedule';

/** Runs the same three-letter hint at 1:30, 1:00 and 0:30 in each timed match. */
export function useLongestWordHintSchedule(remainingSeconds: number, active: boolean, matchKey: string) {
  const played = useRef(new Set<number>());
  const [event, setEvent] = useState<{ second: number } | null>(null);

  useEffect(() => {
    played.current.clear();
    setEvent(null);
  }, [matchKey]);

  useEffect(() => {
    if (!active) {
      setEvent(null);
      // Local rematches can reuse their match key; a fresh 120-second clock is a new match.
      if (remainingSeconds > LONGEST_WORD_HINT_SECONDS[0]) played.current.clear();
      return;
    }
    const second = longestWordHintSecond(remainingSeconds, played.current);
    if (second === null) return;
    played.current.add(second);
    setEvent({ second });
  }, [remainingSeconds, active, matchKey]);

  useEffect(() => {
    if (!event) return;
    const timeout = window.setTimeout(() => {
      setEvent(current => current?.second === event.second ? null : current);
    }, MATCH_WARNING_TOTAL_MS);
    return () => window.clearTimeout(timeout);
  }, [event]);

  return active && event !== null;
}
