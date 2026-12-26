import { useMemo, useRef, useState } from 'react';
import { isLongestGridWord, longestGridWordLength, type CountedWord } from '@/utils/longestGridWord';

export function useLongestGridWord(grid: string[][], entries: CountedWord[], matchKey: string) {
  const gridKey = `${matchKey}:${grid.flat().join('|')}`;
  const longest = useMemo(() => longestGridWordLength(grid, entries), [gridKey, entries]);
  const played = useRef<string | null>(null);
  const [event, setEvent] = useState<{ id: number; gridKey: string } | null>(null);
  const sequence = useRef(0);
  const previousKey = useRef(gridKey);
  if (previousKey.current !== gridKey) {
    previousKey.current = gridKey;
    played.current = null;
  }
  return {
    event: event?.gridKey === gridKey ? event : null,
    celebrate(word: string, accepted = true) {
      if (played.current === gridKey || !isLongestGridWord(word, grid, longest, accepted)) return;
      played.current = gridKey;
      setEvent({ id: ++sequence.current, gridKey });
    },
    complete(id: number) { setEvent(current => current?.id === id ? null : current); },
    reset() { played.current = null; setEvent(null); },
  };
}
