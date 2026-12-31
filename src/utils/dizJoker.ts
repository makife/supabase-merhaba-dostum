import type { CountedWord } from './longestGridWord';

export const DIZ_SLIDE_MS = 450;
export const DIZ_HOLD_MS = 2000;
export const DIZ_INK_PRICE = 25;
export function canUseDizJoker(state: { quantity: number; used: boolean; busy: boolean; jokerActive: boolean; started: boolean; ended: boolean; countdown: boolean; preparing: boolean }) {
  return state.quantity > 0 && !state.used && !state.busy && !state.jokerActive && state.started && !state.ended && !state.countdown && !state.preparing;
}
export type DizArrangement = {
  words: string[];
  tiles: { letter: string; source: number; target: number; group: number }[];
};

// Each physical tile is used once. Random trials prefer more independent groups,
// not a specific (or necessarily the longest) dictionary word.
export function arrangeDizWords(grid: string[][], entries: CountedWord[], excluded = new Set<string>(), random = Math.random): DizArrangement | null {
  const letters = grid.flat();
  if (!letters.length || letters.some(letter => !letter)) return null;
  const counts: Record<string, number> = {};
  letters.forEach(letter => { counts[letter] = (counts[letter] || 0) + 1; });
  const candidates = [...new Set(entries.map(entry => entry.word))].filter(word =>
    /^[A-ZÇĞIİÖŞÜ]{3,}$/.test(word) && word.length <= letters.length && !excluded.has(word) &&
    [...new Set(word)].every(letter => [...word].filter(ch => ch === letter).length <= (counts[letter] || 0)));
  if (!candidates.length) return null;
  let best: DizArrangement | null = null;
  for (let trial = 0; trial < 32; trial++) {
    const shuffled = [...candidates];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.min(i, Math.floor(random() * (i + 1)));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const available = new Set(letters.map((_, index) => index));
    const words: string[] = [];
    const tiles: DizArrangement['tiles'] = [];
    for (const word of shuffled) {
      const remaining = new Set(available);
      const sources: number[] = [];
      for (const letter of word) {
        const source = [...remaining].find(index => letters[index] === letter);
        if (source === undefined) break;
        sources.push(source);
        remaining.delete(source);
      }
      if (sources.length !== word.length) continue;
      const group = words.length;
      words.push(word);
      sources.forEach(source => {
        available.delete(source);
        tiles.push({ letter: letters[source], source, target: tiles.length, group });
      });
      if (available.size < 3) break;
    }
    available.forEach(source => tiles.push({ letter: letters[source], source, target: tiles.length, group: -1 }));
    if (!best || words.length > best.words.length) best = { words, tiles };
  }
  return best;
}