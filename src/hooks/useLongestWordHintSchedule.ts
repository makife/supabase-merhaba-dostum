import { useEffect, useRef, useState } from 'react';
import { MATCH_WARNING_TOTAL_MS } from '@/utils/matchTimeWarning';
import { LONGEST_WORD_HINT_SECONDS, longestWordHintSecond, longestWordHintLetterCount, shouldShowLongestWordHint } from '@/utils/longestWordHintSchedule';

/** Runs a progressively longer hint at 1:30, 1:00 and 0:30 in each timed match. */
export function useLongestWordHintSchedule(remainingSeconds: number, active: boolean, matchKey: string, gridKey: string, longestWord: string) {
  const played = useRef(new Set<number>());
  const lastShownWord = useRef<string | null>(null);
  const [event, setEvent] = useState<{ second: number; gridKey: string } | null>(null);

  useEffect(() => {
    played.current.clear();
    lastShownWord.current = null;
    setEvent(null);
  }, [matchKey]);

  useEffect(() => {
    if (!active) {
      setEvent(null);
      // Local rematches can reuse their match key; a fresh 120-second clock is a new match.
      if (remainingSeconds > LONGEST_WORD_HINT_SECONDS[0]) {
        played.current.clear();
        lastShownWord.current = null;
      }
      return;
    }
    const second = longestWordHintSecond(remainingSeconds, played.current);
    if (second === null) return;
    played.current.add(second);
    if (!shouldShowLongestWordHint(longestWord, lastShownWord.current)) return;
    lastShownWord.current = longestWord;
    setEvent({ second, gridKey });
  }, [remainingSeconds, active, matchKey, gridKey, longestWord]);

  useEffect(() => {
    if (!event) return;
    const timeout = window.setTimeout(() => {
      setEvent(current => current?.second === event.second ? null : current);
    }, MATCH_WARNING_TOTAL_MS);
    return () => window.clearTimeout(timeout);
  }, [event]);

  return active && event !== null && event.gridKey === gridKey ? longestWordHintLetterCount(event.second) : 0;
}
