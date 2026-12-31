import { useEffect, useRef, useState } from 'react';
import { DIZ_HOLD_MS, DIZ_SLIDE_MS, type DizArrangement } from '@/utils/dizJoker';

export default function DizWordArrangement({ arrangement, onComplete }: { arrangement: DizArrangement; onComplete: () => void }) {
  const [phase, setPhase] = useState<'entering' | 'arranging' | 'holding' | 'returning'>('entering');
  const completeRef = useRef(onComplete);
  completeRef.current = onComplete;
  useEffect(() => {
    let secondFrame = 0;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const frame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => {
        setPhase('arranging');
        timers.push(setTimeout(() => setPhase('holding'), DIZ_SLIDE_MS));
        timers.push(setTimeout(() => setPhase('returning'), DIZ_SLIDE_MS + DIZ_HOLD_MS));
        timers.push(setTimeout(() => completeRef.current(), DIZ_SLIDE_MS * 2 + DIZ_HOLD_MS));
      });
    });
    return () => { cancelAnimationFrame(frame); cancelAnimationFrame(secondFrame); timers.forEach(clearTimeout); };
  }, []);
  return <div className="match-diz-arrangement" data-testid="diz-arrangement" data-phase={phase} role="status" aria-label={`Diz: ${arrangement.words.join(', ')}`}>
    {arrangement.tiles.map(tile => {
      const destination = phase === 'holding' || phase === 'arranging' ? tile.target : tile.source;
      const dx = destination % 4 - tile.source % 4;
      const dy = Math.floor(destination / 4) - Math.floor(tile.source / 4);
      return <span key={tile.source} className={`letter-button match-tile match-diz-tile match-diz-tone-${tile.group < 0 ? 'unused' : tile.group % 5}`}
        data-source={tile.source} data-target={tile.target} data-group={tile.group}
        style={{ gridColumn: tile.source % 4 + 1, gridRow: Math.floor(tile.source / 4) + 1,
          transform: `translate(calc(${dx * 100}% + ${dx * 8}px), calc(${dy * 100}% + ${dy} * var(--diz-row-gap)))` }}>
        {tile.letter}
      </span>;
    })}
  </div>;
}