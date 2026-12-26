import { wordTilePositions } from './letterBonuses';
export type CountedWord = { word: string; counts: Record<string, number> };
export const LONGEST_WORD_BONUS_POINTS = 50;

// Match rules allow any tile order, but each copy of a letter can be used once.
export function longestGridWord(grid: string[][], entries: CountedWord[]): string {
  const letters = grid.flat();
  if (!letters.length || letters.some(letter => !letter)) return '';
  const available: Record<string, number> = {};
  for (const letter of letters) available[letter] = (available[letter] || 0) + 1;
  let longest = '';
  for (const { word, counts } of entries) {
    if (word.length <= longest.length || word.length > letters.length || !/^[A-ZÇĞIİÖŞÜ]{3,}$/.test(word)) continue;
    if (Object.entries(counts).every(([letter, count]) => (available[letter] || 0) >= count)) longest = word;
  }
  return longest;
}

export function longestGridWordLength(grid: string[][], entries: CountedWord[]): number {
  return longestGridWord(grid, entries).length;
}

export function longestWordHintPositions(word: string, grid: string[][], count = 3) {
  return wordTilePositions(word, grid).slice(0, count);
}

export function longestWordReward(word: string, grid: string[][], longest: number, accepted: boolean, claimed: boolean) {
  return !claimed && isLongestGridWord(word, grid, longest, accepted) ? LONGEST_WORD_BONUS_POINTS : 0;
}

export function isLongestGridWord(word: string, grid: string[][], longest: number, accepted: boolean): boolean {
  const normalized = word.trim().toLocaleUpperCase('tr-TR');
  if (!accepted || longest < 3 || normalized.length !== longest) return false;
  const available = [...grid.flat()];
  for (const letter of normalized) {
    const index = available.indexOf(letter);
    if (index < 0) return false;
    available.splice(index, 1);
  }
  return true;
}
