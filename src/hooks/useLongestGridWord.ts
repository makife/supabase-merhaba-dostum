import { useMemo, useRef, useState } from 'react';
import { longestGridWord, longestWordHintPositions, longestWordReward, type CountedWord } from '@/utils/longestGridWord';

export function useLongestGridWord(grid: string[][], entries: CountedWord[], matchKey: string, onFind?: (word: string, grid: string[][]) => void) {
  const gridKey = `${matchKey}:${grid.flat().join('|')}`;
  const longest = useMemo(() => longestGridWord(grid, entries), [gridKey, entries]);
  const hintPositions = useMemo(() => longestWordHintPositions(longest, grid, 5), [gridKey, longest]);
  const played = useRef<string | null>(null);
  const [event, setEvent] = useState<{ id: number; gridKey: string } | null>(null);
  const sequence = useRef(0);
  const previousKey = useRef(gridKey);
  if (previousKey.current !== gridKey) {
    previousKey.current = gridKey;
    played.current = null;
  }
  return {
    word: longest,
    found: played.current === gridKey,
    hintPositions,
    event: event?.gridKey === gridKey ? event : null,
    celebrate(word: string, accepted = true) {
      const reward = longestWordReward(word, grid, longest.length, accepted, played.current === gridKey);
      if (!reward) return 0;
      played.current = gridKey;
      setEvent({ id: ++sequence.current, gridKey });
      onFind?.(word, grid);
      return reward;
    },
    complete(id: number) { setEvent(current => current?.id === id ? null : current); },
    reset() { played.current = null; setEvent(null); },
  };
}
