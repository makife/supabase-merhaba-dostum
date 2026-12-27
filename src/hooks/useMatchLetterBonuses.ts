import { useCallback, useEffect, useRef, useState } from "react";
import { claimLetterBonuses, initialLetterBonuses, replaceLetterBonuses,
  type LetterBonuses, type TilePosition } from "@/utils/letterBonuses";

export function useMatchLetterBonuses(grid: string[][], matchKey: string) {
  const [bonuses, setBonuses] = useState<LetterBonuses>({});
  const [epoch, setEpoch] = useState(0);
  const ref = useRef<LetterBonuses>({});
  const previous = useRef<{ key: string; letters: string[] } | null>(null);
  const publish = useCallback((value: LetterBonuses) => {
    ref.current = value;
    setBonuses(value);
  }, []);
  useEffect(() => {
    const letters = grid.flat();
    if (letters.length !== 16 || letters.some(letter => !letter)) {
      previous.current = null;
      publish({});
      return;
    }
    if (!previous.current || previous.current.key !== matchKey) {
      publish(initialLetterBonuses(grid, matchKey));
    } else {
      const changed = letters.flatMap((letter, index) =>
        letter !== previous.current.letters[index] ? [index] : []);
      if (changed.length) publish(replaceLetterBonuses(ref.current, grid, changed));
    }
    previous.current = { key: matchKey, letters };
  }, [grid, matchKey, publish, epoch]);

  const claim = useCallback((positions: TilePosition[], accepted = true) => {
    const result = claimLetterBonuses(ref.current, positions, accepted);
    publish(result.bonuses); // ref is synchronous: rapid submissions cannot spend twice.
    return result.amount;
  }, [publish]);
  const replace = useCallback((newGrid: string[][], positions: { row: number; col: number }[]) => {
    publish(replaceLetterBonuses(ref.current, newGrid, positions.map(p => p.row * 4 + p.col)));
    previous.current = { key: matchKey, letters: newGrid.flat() };
  }, [matchKey, publish]);
  const reset = useCallback(() => {
    previous.current = null;
    publish({});
    setEpoch(value => value + 1);
  }, [publish]);
  const restore = useCallback((oldGrid: string[][], oldBonuses: LetterBonuses) => {
    previous.current = { key: matchKey, letters: oldGrid.flat() };
    publish(oldBonuses);
  }, [matchKey, publish]);
  return { bonuses, claim, replace, restore, reset };
}